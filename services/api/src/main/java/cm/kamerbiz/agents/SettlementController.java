package cm.kamerbiz.agents;

import cm.kamerbiz.business.BusinessMembershipAuthorizationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Validated
@RequestMapping("/api/v1")
@Transactional
public class SettlementController {
  private final JdbcTemplate db;
  private final BusinessMembershipAuthorizationService memberships;
  private final AgentNetworkService agents;

  public SettlementController(
      JdbcTemplate db,
      BusinessMembershipAuthorizationService memberships,
      AgentNetworkService agents) {
    this.db = db;
    this.memberships = memberships;
    this.agents = agents;
  }

  public record Schedule(
      String mode, int weekday, int monthday, int revision, LocalDate nextPaymentOn) {}

  public record ScheduleRequest(
      @NotNull @Pattern(regexp = "ON_REQUEST|DAILY|WEEKLY|MONTHLY") String mode,
      @Min(1) @Max(7) int weekday,
      @Min(1) @Max(31) int monthday,
      @Min(0) int expectedRevision) {}

  public record Response(
      @NotNull UUID requestKey,
      @Min(0) int expectedRevision,
      @NotNull @Pattern(regexp = "CONFIRMED|DISPUTED") String decision,
      @Size(max = 500) String reason) {}

  private UUID owner(Jwt jwt, UUID business) {
    return memberships
        .requireMembership(jwt, business, AgentNetworkService.COMMISSION_OWNERS)
        .getUser()
        .getId();
  }

  @GetMapping("/businesses/{business}/settlement")
  @Transactional(readOnly = true)
  public Schedule settings(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID business) {
    owner(jwt, business);
    return schedule(business);
  }

  private Schedule schedule(UUID business) {
    return db.queryForObject(
        """
        select settlement_mode,settlement_weekday,settlement_monthday,settlement_revision,
          next_settlement_date(settlement_mode,settlement_weekday,settlement_monthday,(now() at time zone 'Africa/Douala')::date)
        from business_account where id=?
        """,
        (rs, n) ->
            new Schedule(
                rs.getString(1),
                rs.getInt(2),
                rs.getInt(3),
                rs.getInt(4),
                rs.getObject(5, LocalDate.class)),
        business);
  }

  @PutMapping("/businesses/{business}/settlement")
  public Schedule update(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @Valid @RequestBody ScheduleRequest request) {
    UUID actor = owner(jwt, business);
    db.queryForObject(
        "select id from business_account where id=? for update", UUID.class, business);
    Schedule prior = schedule(business);
    if (request.expectedRevision() != prior.revision())
      throw conflict("Settlement settings changed. Refresh first.");
    db.update(
        "update business_account set settlement_mode=?,settlement_weekday=?,settlement_monthday=?,settlement_revision=settlement_revision+1 where id=?",
        request.mode(),
        request.weekday(),
        request.monthday(),
        business);
    if (!request.mode().equals("ON_REQUEST"))
      db.update(
          """
          update agent_commission set due_on=next_settlement_date(?,?,?,(now() at time zone 'Africa/Douala')::date)
          where business_id=? and status='PAYABLE' and due_on is null
          """,
          request.mode(),
          request.weekday(),
          request.monthday(),
          business);
    Schedule next = schedule(business);
    db.update(
        "insert into platform_audit(actor_id,action,target_id,previous_value,new_value,reason) values(?,'SETTLEMENT_SCHEDULE',?,?,?,?)",
        actor,
        business,
        prior.toString(),
        next.toString(),
        "Owner changed the payment schedule; existing deadlines are preserved.");
    return next;
  }

  @GetMapping("/agent/settlements")
  @Transactional(readOnly = true)
  public List<Map<String, Object>> balances(
      @AuthenticationPrincipal Jwt jwt, @RequestParam(defaultValue = "0") int page) {
    UUID agent = agents.agentId(jwt);
    return db.queryForList(
        """
        select b.id,b.name,b.settlement_mode as mode,b.settlement_weekday as weekday,b.settlement_monthday as monthday,
          coalesce(sum(c.amount) filter(where c.status='PAYABLE'),0)::text as payable,
          coalesce(sum(c.amount) filter(where c.status='PAYABLE' and c.due_on<(now() at time zone 'Africa/Douala')::date),0)::text as overdue,
          min(c.due_on) filter(where c.status='PAYABLE')::text as "dueOn"
        from agent_commission c join business_account b on b.id=c.business_id
        where c.agent_id=? group by b.id order by b.name,b.id limit 50 offset ?
        """,
        agent,
        AgentNetworkService.offset(page));
  }

  @PostMapping("/agent/payouts/{payout}/response")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void respond(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID payout,
      @Valid @RequestBody Response request) {
    UUID actor = agents.agentId(jwt);
    String reason = request.reason() == null ? "" : request.reason().strip();
    if ((request.decision().equals("DISPUTED") && reason.isEmpty())
        || (request.decision().equals("CONFIRMED") && !reason.isEmpty()))
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Provide a reason only when reporting a discrepancy.");
    var receipts =
        db.queryForList(
            "select business_id,receipt_status,receipt_revision from agent_payout where id=? and agent_id=? for update",
            payout,
            actor);
    if (receipts.isEmpty()) throw missing();
    var receipt = receipts.getFirst();
    var prior =
        db.queryForList(
            "select status,reason,expected_revision from payout_response_event where payout_id=? and request_key=?",
            payout,
            request.requestKey());
    if (!prior.isEmpty()) {
      var saved = prior.getFirst();
      if (saved.get("status").equals(request.decision())
          && saved.get("reason").equals(reason)
          && saved.get("expected_revision").equals(request.expectedRevision())) return;
      throw conflict("Response request key already used.");
    }
    if (!receipt.get("receipt_revision").equals(request.expectedRevision()))
      throw conflict("The receipt changed. Refresh first.");
    if (receipt.get("receipt_status").equals(request.decision()))
      throw conflict("This response is already recorded.");
    db.update(
        "insert into payout_response_event(payout_id,request_key,actor_id,prior_status,status,reason,expected_revision) values(?,?,?,?,?,?,?)",
        payout,
        request.requestKey(),
        actor,
        receipt.get("receipt_status"),
        request.decision(),
        reason,
        request.expectedRevision());
    db.update(
        "update agent_payout set receipt_status=?,receipt_reason=?,receipt_at=now(),receipt_revision=receipt_revision+1 where id=?",
        request.decision(),
        reason,
        payout);
    if (request.decision().equals("DISPUTED")) {
      db.queryForList(
          "select c.id from agent_commission c join payout_item p on p.commission_id=c.id where p.payout_id=? order by c.id for update of c",
          payout);
      db.update(
          """
          with candidates as materialized (
            select c.id,c.status from agent_commission c join payout_item p on p.commission_id=c.id
            where p.payout_id=? order by c.id for update of c
          ), changed as (
            update agent_commission c set status='DISPUTED' from candidates previous
            where c.id=previous.id returning c.id,c.amount,previous.status as prior_status
          ) insert into commission_event(commission_id,prior_status,status,amount,actor_id,reason)
          select id,prior_status,'DISPUTED',amount,?,? from changed
          """,
          payout,
          actor,
          reason);
    }
    db.update(
        """
        insert into account_notification(user_id,kind,reference)
        select m.user_id,?,? from business_membership m join user_account u on u.id=m.user_id
        where m.business_id=? and m.role='OWNER' and u.status='ACTIVE'
        """,
        "PAYOUT_" + request.decision(),
        payout.toString(),
        receipt.get("business_id"));
  }

  @GetMapping("/agent/payouts/{payout}/responses")
  @Transactional(readOnly = true)
  public List<ResponseEvent> agentHistory(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID payout,
      @RequestParam(defaultValue = "0") int page) {
    UUID agent = agents.agentId(jwt);
    if (db.queryForObject(
            "select count(*) from agent_payout where id=? and agent_id=?",
            Integer.class,
            payout,
            agent)
        == 0) throw missing();
    return history(payout, page);
  }

  @GetMapping("/businesses/{business}/payouts/{payout}/responses")
  @Transactional(readOnly = true)
  public List<ResponseEvent> ownerHistory(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @PathVariable UUID payout,
      @RequestParam(defaultValue = "0") int page) {
    owner(jwt, business);
    if (db.queryForObject(
            "select count(*) from agent_payout where id=? and business_id=?",
            Integer.class,
            payout,
            business)
        == 0) throw missing();
    return history(payout, page);
  }

  public record ResponseEvent(
      String priorStatus, String status, String reason, java.time.Instant recordedAt) {}

  private List<ResponseEvent> history(UUID payout, int page) {
    return db.query(
        "select prior_status,status,reason,recorded_at from payout_response_event where payout_id=? order by expected_revision desc,id limit 50 offset ?",
        (rs, n) ->
            new ResponseEvent(
                rs.getString(1), rs.getString(2), rs.getString(3), rs.getTimestamp(4).toInstant()),
        payout,
        AgentNetworkService.offset(page));
  }

  private static ResponseStatusException missing() {
    return new ResponseStatusException(HttpStatus.NOT_FOUND);
  }

  private static ResponseStatusException conflict(String message) {
    return new ResponseStatusException(HttpStatus.CONFLICT, message);
  }
}
