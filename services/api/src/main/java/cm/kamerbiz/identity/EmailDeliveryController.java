package cm.kamerbiz.identity;

import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/admin/email-delivery")
@Transactional
public class EmailDeliveryController {
  private final JdbcTemplate db;
  private final IdentityService identities;
  private final boolean enabled;

  public EmailDeliveryController(
      JdbcTemplate db,
      IdentityService identities,
      @Value("${app.notifications.email-enabled:false}") boolean enabled) {
    this.db = db;
    this.identities = identities;
    this.enabled = enabled;
  }

  private UUID admin(Jwt jwt) {
    var user = identities.synchronize(jwt);
    if (!identities.isPlatformAdmin(user))
      throw new AccessDeniedException("Administrator access required.");
    return user.getId();
  }

  private static final String QUEUE =
      """
      with deliveries as (
        select n.id,'NOTIFICATION'::text kind,u.email,
          case when n.email_sent_at is not null then 'SENT'
            when n.created_at<now()-interval '7 days' or u.status<>'ACTIVE' or not u.email_verified or nullif(btrim(u.email),'') is null then 'UNAVAILABLE'
            when n.email_attempts>=8 then 'FAILED' when n.email_attempts>0 then 'RETRYING' else 'QUEUED' end status,
          n.email_attempts attempts,n.email_failure_kind failure,
          coalesce(n.email_failure_at,n.email_sent_at,n.created_at) updated,
          n.email_next_attempt next_attempt
        from account_notification n join user_account u on u.id=n.user_id
        where n.kind not in ('COMMISSION_REMINDER','WEEKLY_SUMMARY')
        union all
        select t.id,'INVITATION',t.email,
          case when t.email_sent_at is not null then 'SENT'
            when t.closed_at is not null or t.expires_at<=now() then 'UNAVAILABLE'
            when t.email_status='FAILED' then 'FAILED' else 'QUEUED' end,
          case when t.email_status in ('SENT','FAILED') then 1 else 0 end,t.email_failure_kind,
          coalesce(t.email_failure_at,t.email_sent_at,t.expires_at-interval '7 days'),null::timestamptz
        from team_invitation t where t.email_status<>'NONE'
      )
      """;

  public record Queue(
      boolean enabled,
      Map<String, Object> counts,
      List<Map<String, Object>> entries,
      boolean hasNext) {}

  @GetMapping
  public Queue list(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(defaultValue = "ATTENTION") String status,
      @RequestParam(defaultValue = "0") int page) {
    admin(jwt);
    if (!Set.of("ATTENTION", "ALL", "QUEUED", "RETRYING", "FAILED", "SENT", "UNAVAILABLE")
        .contains(status)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    long offset = AdministrationService.offset(page);
    var counts =
        db.queryForMap(
            QUEUE
                + "select count(*) filter(where status='FAILED') failed,count(*) filter(where status='RETRYING') retrying,count(*) filter(where status='QUEUED') queued,count(*) filter(where status='SENT') accepted from deliveries");
    var entries =
        db.queryForList(
            QUEUE
                + """
                select id,kind,status,attempts,failure,updated as "updatedAt",
                  case when status='RETRYING' then next_attempt end as "nextAttemptAt",
                  case when position('@' in email)>1 then left(email,1)||'***@'||split_part(email,'@',2) else '—' end recipient,
                  (? and kind='NOTIFICATION' and status='FAILED') as "canRetry"
                from deliveries where (?='ALL' or status=? or (?='ATTENTION' and status in ('FAILED','RETRYING')))
                order by updated desc,id limit 51 offset ?
                """,
            enabled,
            status,
            status,
            status,
            offset);
    return new Queue(
        enabled,
        counts,
        entries.size() > 50 ? entries.subList(0, 50) : entries,
        entries.size() > 50);
  }

  @PostMapping("/{id}/retry")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void retry(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    UUID actor = admin(jwt);
    if (!enabled)
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Email delivery is disabled.");
    int changed =
        db.update(
            """
            update account_notification n set email_attempts=0,email_next_attempt=now(),email_failure_at=null,email_failure_kind=null
            where n.id=? and n.email_sent_at is null and n.email_attempts>=8 and n.created_at>=now()-interval '7 days'
              and n.kind not in ('COMMISSION_REMINDER','WEEKLY_SUMMARY')
              and exists(select 1 from user_account u where u.id=n.user_id and u.status='ACTIVE' and u.email_verified and nullif(btrim(u.email),'') is not null)
            """,
            id);
    if (changed != 1)
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "This message cannot be retried. Refresh the queue.");
    db.update(
        "insert into platform_audit(actor_id,action,target_id,previous_value,new_value,reason) values(?,'EMAIL_RETRY',?,'FAILED','QUEUED','Administrator requested retry after reviewing email delivery')",
        actor,
        id);
  }
}
