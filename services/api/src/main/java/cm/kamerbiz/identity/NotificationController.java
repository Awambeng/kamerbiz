package cm.kamerbiz.identity;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/account/notifications")
public class NotificationController {
  private final JdbcTemplate db;
  private final IdentityService identities;

  public NotificationController(JdbcTemplate db, IdentityService identities) {
    this.db = db;
    this.identities = identities;
  }

  @GetMapping
  public List<Map<String, Object>> list(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "false") boolean unreadOnly) {
    return listFor(jwt, page, unreadOnly);
  }

  public List<Map<String, Object>> list(Jwt jwt, int page) {
    return listFor(jwt, page, false);
  }

  private List<Map<String, Object>> listFor(Jwt jwt, int page, boolean unreadOnly) {
    return db.queryForList(
        """
        with inbox as (
          select id,user_id,kind,reference,created_at,read_at,
            case when pg_input_is_valid(reference, 'uuid') then reference::uuid end as target_id
          from account_notification where user_id=? and (not ? or read_at is null)
          order by created_at desc,id limit 50 offset ?
        )
        select n.id,n.kind,n.reference,n.created_at as "createdAt",n.read_at as "readAt",
          a.kind as "attentionKind",ab.name as "businessName",to_char(a.period_on,'YYYY-MM-DD') as "periodOn",a.stage,
          case when a.kind='REMINDER' then (select coalesce(sum(ac.amount),0)::text from agent_commission ac
            where ac.business_id=a.business_id and ac.status='PAYABLE' and ac.due_on<=(now() at time zone 'Africa/Douala')::date+1
              and (a.audience='OWNER' or ac.agent_id=n.user_id)) end as "scheduledAmount",
          case
            when a.kind='WEEKLY' then '/workspace/overview?business=' || a.business_id || '&summaryWeek=' || a.period_on
            when a.audience='OWNER' then '/workspace/commissions?business=' || a.business_id
            when a.audience='AGENT' then '/agent?tab=activity'

            when n.kind='VERIFICATION_UPDATED' and exists(select 1 from business_membership vm where vm.business_id=n.target_id and vm.user_id=n.user_id and vm.role='OWNER')
              then '/workspace/profile?business=' || n.target_id
            when o.id is not null then '/workspace/' ||
              case when starts_with(n.kind,'PAYMENT_') then 'payments' else 'orders' end ||
              '?business=' || o.business_id || '&focus=' || o.id
            when c.agent_id=n.user_id then '/agent?tab=activity&focus=' || c.id
            when c.id is not null and cm.role='OWNER' then
              '/workspace/commissions?business=' || c.business_id || '&focus=' || c.id
            when p.agent_id=n.user_id then '/agent?tab=activity&ledger=payouts&focus=' || p.id
            when p.id is not null then '/workspace/commissions?business=' || p.business_id || '&ledger=payouts&focus=' || p.id
          end as destination
        from inbox n
        left join account_attention_notice a on a.id=n.target_id and a.user_id=n.user_id
          and ((n.kind='COMMISSION_REMINDER' and a.kind='REMINDER') or (n.kind='WEEKLY_SUMMARY' and a.kind='WEEKLY'))
          and ((a.audience='OWNER' and exists(select 1 from business_membership am where am.business_id=a.business_id and am.user_id=n.user_id and am.role='OWNER'))
            or (a.audience='AGENT' and exists(select 1 from agent_profile ap where ap.user_id=n.user_id)
              and exists(select 1 from user_platform_role ar where ar.user_id=n.user_id and ar.role='AGENT')))
        left join business_account ab on ab.id=a.business_id
        left join customer_order o on o.reference=n.reference
          and (n.kind='NEW_ORDER' or starts_with(n.kind,'ORDER_') or starts_with(n.kind,'PAYMENT_')
            or starts_with(n.kind,'FULFILMENT_') or n.kind='REFUND_RECORDED')
          and exists (select 1 from business_membership m where m.business_id=o.business_id and m.user_id=n.user_id)
        left join agent_commission c on c.id=n.target_id and starts_with(n.kind,'COMMISSION_') and n.kind<>'COMMISSION_REMINDER'
        left join business_membership cm on cm.business_id=c.business_id and cm.user_id=n.user_id
        left join agent_payout p on p.id=n.target_id and n.kind in ('PAYOUT_RECORDED','PAYOUT_CONFIRMED','PAYOUT_DISPUTED')
          and (p.agent_id=n.user_id or exists(select 1 from business_membership m where m.business_id=p.business_id and m.user_id=n.user_id and m.role='OWNER'))
        order by n.created_at desc,n.id
        """,
        identities.synchronize(jwt).getId(),
        unreadOnly,
        AdministrationService.offset(page));
  }

  public record Unread(long count) {}

  @GetMapping("/unread")
  public Unread unread(@AuthenticationPrincipal Jwt jwt) {
    return new Unread(
        db.queryForObject(
            "select count(*) from account_notification where user_id=? and read_at is null",
            Long.class,
            identities.synchronize(jwt).getId()));
  }

  @PostMapping("/read-all")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void readAll(@AuthenticationPrincipal Jwt jwt) {
    db.update(
        "update account_notification set read_at=now() where user_id=? and read_at is null",
        identities.synchronize(jwt).getId());
  }

  @PostMapping("/{id}/read")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void read(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    if (db.update(
            "update account_notification set read_at=coalesce(read_at,now()) where id=? and user_id=?",
            id,
            identities.synchronize(jwt).getId())
        == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
  }
}
