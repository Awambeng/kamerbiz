package cm.kamerbiz.agents;

import cm.kamerbiz.business.BusinessMembershipAuthorizationService;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class CommissionResolutionService {
  private final JdbcClient db;
  private final AgentNetworkService agents;
  private final BusinessMembershipAuthorizationService memberships;

  public CommissionResolutionService(
      JdbcClient db,
      AgentNetworkService agents,
      BusinessMembershipAuthorizationService memberships) {
    this.db = db;
    this.agents = agents;
    this.memberships = memberships;
  }

  public record Proposal(@NotBlank @Size(max = 500) String reason) {}

  public record Decision(
      @Pattern(regexp = "ACCEPTED|DECLINED|WITHDRAWN") @NotBlank String decision,
      @Size(max = 500) String reason) {}

  public record Resolution(
      UUID id,
      String proposedSide,
      String reason,
      String proposedStatus,
      BigDecimal amount,
      String status,
      boolean stale,
      String responseReason,
      Instant createdAt) {}

  private record Snapshot(
      UUID id,
      UUID businessId,
      UUID agentId,
      String status,
      String nextStatus,
      BigDecimal amount,
      long eventId) {}

  private record Stored(
      UUID id,
      UUID commissionId,
      String proposedSide,
      String reason,
      String proposedStatus,
      BigDecimal expectedAmount,
      long expectedEvent,
      String status,
      String responseReason,
      Instant createdAt) {}

  private UUID actor(Jwt jwt, UUID business) {
    return business == null
        ? agents.agentId(jwt)
        : memberships
            .requireMembership(jwt, business, AgentNetworkService.COMMISSION_OWNERS)
            .getUser()
            .getId();
  }

  private Snapshot scoped(UUID actor, UUID business, UUID id, boolean lock) {
    // Match the order -> commission lock order used by refunds and fulfilment.
    db.sql(
            "SELECT o.id FROM customer_order o JOIN agent_commission c ON c.order_id=o.id "
                + "WHERE c.id=:id AND "
                + (business == null ? "c.agent_id=:scope" : "c.business_id=:scope")
                + (lock ? " FOR UPDATE OF o" : ""))
        .param("id", id)
        .param("scope", business == null ? actor : business)
        .query(UUID.class)
        .optional()
        .orElseThrow(AgentNetworkService::missing);
    return db.sql(
            """
            SELECT c.id,c.business_id,c.agent_id,c.status,c.amount,
              CASE WHEN c.amount=0 OR o.order_status IN ('CANCELLED','EXPIRED','REJECTED') THEN 'REVERSED'
                WHEN EXISTS(SELECT 1 FROM payout_item pi WHERE pi.commission_id=c.id) THEN 'PAID'
                WHEN o.payment_status='VERIFIED' AND o.order_status='COMPLETED'
                  AND o.fulfilment_status IN ('COMPLETED','DELIVERED') THEN 'PAYABLE'
                ELSE 'PENDING' END AS next_status,
              coalesce((SELECT max(e.id) FROM commission_event e WHERE e.commission_id=c.id),0) AS event_id
            FROM agent_commission c JOIN customer_order o ON o.id=c.order_id WHERE c.id=?
            """
                + (lock ? " FOR UPDATE OF c" : ""))
        .param(id)
        .query(Snapshot.class)
        .single();
  }

  private List<Stored> stored(UUID id) {
    return db.sql(
            """
            SELECT id,commission_id,proposed_side,reason,proposed_status,expected_amount,expected_event,
              status,response_reason,created_at FROM commission_resolution
            WHERE commission_id=? ORDER BY created_at DESC,id DESC LIMIT 50
            """)
        .param(id)
        .query(Stored.class)
        .list();
  }

  private boolean stale(Stored p, Snapshot c) {
    return !c.status().equals("DISPUTED")
        || c.eventId() != p.expectedEvent()
        || c.amount().compareTo(p.expectedAmount()) != 0
        || !c.nextStatus().equals(p.proposedStatus());
  }

  public List<Resolution> list(Jwt jwt, UUID business, UUID id) {
    var c = scoped(actor(jwt, business), business, id, false);
    return stored(id).stream()
        .map(p ->
            new Resolution(
                p.id(),
                p.proposedSide(),
                p.reason(),
                p.proposedStatus(),
                p.expectedAmount(),
                p.status(),
                p.status().equals("PENDING") && stale(p, c),
                p.responseReason(),
                p.createdAt()))
        .toList();
  }

  public void propose(Jwt jwt, UUID business, UUID id, String reason) {
    UUID actor = actor(jwt, business);
    var c = scoped(actor, business, id, true);
    if (!c.status().equals("DISPUTED")) throw conflict("No open dispute.");
    for (var p : stored(id)) {
      if (p.status().equals("PENDING")) {
        if (!stale(p, c)) throw conflict("A resolution is already awaiting a response.");
        db.sql("UPDATE commission_resolution SET status='STALE',responded_at=now() WHERE id=?")
            .param(p.id())
            .update();
      }
    }
    db.sql(
            """
            INSERT INTO commission_resolution(commission_id,proposed_by,proposed_side,reason,
                expected_event,expected_amount,proposed_status) VALUES(?,?,?,?,?,?,?)
            """)
        .params(
            id,
            actor,
            business == null ? "AGENT" : "VENDOR",
            reason.strip(),
            c.eventId(),
            c.amount(),
            c.nextStatus())
        .update();
  }

  public void respond(Jwt jwt, UUID business, UUID id, UUID proposal, Decision request) {
    UUID actor = actor(jwt, business);
    var c = scoped(actor, business, id, true);
    var p =
        stored(id).stream()
            .filter(row -> row.id().equals(proposal))
            .findFirst()
            .orElseThrow(AgentNetworkService::missing);
    String side = business == null ? "AGENT" : "VENDOR";
    if (request.decision().equals("WITHDRAWN") != p.proposedSide().equals(side))
      throw new AccessDeniedException("The other party must respond to the proposal.");
    if (!p.status().equals("PENDING")) throw conflict("This proposal has already been answered.");
    if (stale(p, c)) throw conflict("Commission changed. Review it and propose a new resolution.");
    String reason = request.reason() == null ? "" : request.reason().strip();
    if (request.decision().equals("DECLINED") && reason.isEmpty())
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Give a reason for declining.");
    db.sql(
            """
            UPDATE commission_resolution SET status=?,responded_by=?,response_reason=?,responded_at=now()
            WHERE id=?
            """)
        .params(request.decision(), actor, reason, p.id())
        .update();
    if (request.decision().equals("ACCEPTED")) {
      // Agreement restores only the state supported by the current order and payout ledger.
      db.sql(
              "UPDATE agent_commission SET status=?,amount=CASE WHEN ?='REVERSED' THEN 0 ELSE amount END WHERE id=?")
          .params(c.nextStatus(), c.nextStatus(), id)
          .update();
      db.sql(
              """
              INSERT INTO commission_event(commission_id,prior_status,status,amount,actor_id,reason)
              SELECT id,'DISPUTED',status,amount,?,? FROM agent_commission WHERE id=?
              """)
          .params(
              actor,
              "Agreed resolution: " + p.reason().substring(0, Math.min(480, p.reason().length())),
              id)
          .update();
    }
  }

  private static ResponseStatusException conflict(String reason) {
    return new ResponseStatusException(HttpStatus.CONFLICT, reason);
  }
}
