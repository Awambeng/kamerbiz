package cm.kamerbiz.attention;

import cm.kamerbiz.business.*;
import cm.kamerbiz.identity.IdentityService;
import java.time.*;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class AttentionService {
  public static final ZoneId ZONE = ZoneId.of("Africa/Douala");
  private final JdbcTemplate db;
  private final IdentityService identities;
  private final BusinessMembershipAuthorizationService authorization;

  public AttentionService(
      JdbcTemplate db,
      IdentityService identities,
      BusinessMembershipAuthorizationService authorization) {
    this.db = db;
    this.identities = identities;
    this.authorization = authorization;
  }

  public record Preferences(
      boolean paymentReminders, boolean weeklySummaries, int revision, boolean owner) {}

  public Preferences preferences(Jwt jwt) {
    return preferences(identities.synchronize(jwt).getId());
  }

  private Preferences preferences(UUID user) {
    boolean owner =
        Boolean.TRUE.equals(
            db.queryForObject(
                "select exists(select 1 from business_membership where user_id=? and role='OWNER')",
                Boolean.class,
                user));
    return db
        .query(
            "select payment_reminders,weekly_summaries,revision from account_attention_preference where user_id=?",
            (rs, n) -> new Preferences(rs.getBoolean(1), rs.getBoolean(2), rs.getInt(3), owner),
            user)
        .stream()
        .findFirst()
        .orElse(new Preferences(true, true, 0, owner));
  }

  public Preferences update(Jwt jwt, boolean payments, boolean weekly, int expected) {
    UUID user = identities.synchronize(jwt).getId();
    db.queryForObject(
        "select 1 from pg_advisory_xact_lock(hashtextextended(?,0))",
        Integer.class,
        "attention-preference:" + user);
    if (expected < 0 || preferences(user).revision() != expected)
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Preferences changed. Refresh first.");
    db.update(
        "insert into account_attention_preference(user_id,payment_reminders,weekly_summaries) values(?,?,?) on conflict(user_id) do update set payment_reminders=excluded.payment_reminders,weekly_summaries=excluded.weekly_summaries,revision=account_attention_preference.revision+1",
        user,
        payments,
        weekly);
    return preferences(user);
  }

  public int generate(LocalDate today) {
    if (!Boolean.TRUE.equals(
        db.queryForObject(
            "select pg_try_advisory_xact_lock(hashtextextended('account-attention-generation',0))",
            Boolean.class))) return 0;
    int count = 0;
    var groups =
        db.queryForList(
            """
            with recipients as (
              select m.user_id,c.business_id,'OWNER'::text audience,c.amount,c.due_on
              from agent_commission c join business_membership m on m.business_id=c.business_id and m.role='OWNER' where c.status='PAYABLE' and c.amount>0 and c.due_on<=?::date+1
              union all
              select c.agent_id,c.business_id,'AGENT',c.amount,c.due_on from agent_commission c
              where c.status='PAYABLE' and c.amount>0 and c.due_on<=?::date+1 and exists(select 1 from agent_profile a where a.user_id=c.agent_id)
                and exists(select 1 from user_platform_role r where r.user_id=c.agent_id and r.role='AGENT')
            ), grouped as (
              select user_id,business_id,audience,
                case when count(*) filter(where due_on<?)>0 then 'OVERDUE' when count(*) filter(where due_on=?)>0 then 'DUE' else 'SOON' end stage,
                count(*) filter(where due_on>=?) upcoming
              from recipients group by user_id,business_id,audience
            )
            select g.* from grouped g join user_account u on u.id=g.user_id left join account_attention_preference p on p.user_id=g.user_id
            where u.status='ACTIVE' and coalesce(p.payment_reminders,true)
              and not exists(select 1 from account_attention_notice n where n.user_id=g.user_id and n.business_id=g.business_id and n.audience=g.audience and n.kind='REMINDER' and n.period_on=?)
              and (g.stage<>'OVERDUE' or g.upcoming>0 or not exists(select 1 from account_attention_notice n where n.user_id=g.user_id and n.business_id=g.business_id and n.audience=g.audience and n.kind='REMINDER' and n.stage='OVERDUE' and n.period_on>?::date-7))
            order by g.business_id,g.user_id,g.audience limit 100
            """,
            today,
            today,
            today,
            today,
            today,
            today,
            today);
    for (var row : groups) if (notify(row, "REMINDER", (String) row.get("stage"), today)) count++;
    LocalDate week = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).minusWeeks(1);
    var owners =
        db.queryForList(
            """
            select m.user_id,m.business_id,'OWNER'::text audience from business_membership m join user_account u on u.id=m.user_id
            join business_account b on b.id=m.business_id left join account_attention_preference p on p.user_id=m.user_id
            where m.role='OWNER' and u.status='ACTIVE' and coalesce(p.weekly_summaries,true)
              and b.created_at<? and not exists(select 1 from account_attention_notice n where n.user_id=m.user_id and n.business_id=m.business_id and n.kind='WEEKLY' and n.period_on=?)
              and (exists(select 1 from customer_order o where o.business_id=b.id and o.created_at>=? and o.created_at<?)
                or exists(select 1 from customer_order s where s.business_id=b.id and s.payment_status='SUBMITTED')
                or exists(select 1 from product pr where pr.business_id=b.id and not pr.archived and not pr.moderated and pr.stock_quantity<=5)
                or exists(select 1 from agent_commission c where c.business_id=b.id and c.status='PAYABLE'))
            order by m.business_id,m.user_id limit 100
            """,
            week.plusWeeks(1).atStartOfDay(ZONE).toOffsetDateTime(),
            week,
            week.atStartOfDay(ZONE).toOffsetDateTime(),
            week.plusWeeks(1).atStartOfDay(ZONE).toOffsetDateTime());
    for (var row : owners) if (notify(row, "WEEKLY", "SUMMARY", week)) count++;
    return count;
  }

  private boolean notify(Map<String, Object> row, String kind, String stage, LocalDate date) {
    UUID id = UUID.randomUUID();
    int inserted =
        db.update(
            "insert into account_attention_notice(id,user_id,business_id,audience,kind,stage,period_on) values(?,?,?,?,?,?,?) on conflict do nothing",
            id,
            row.get("user_id"),
            row.get("business_id"),
            row.get("audience"),
            kind,
            stage,
            date);
    if (inserted == 0) return false;
    db.update(
        "insert into account_notification(user_id,kind,reference) values(?,?,?)",
        row.get("user_id"),
        kind.equals("WEEKLY") ? "WEEKLY_SUMMARY" : "COMMISSION_REMINDER",
        id.toString());
    return true;
  }

  public record PeriodTotals(long orders, long completed, String netSales) {}

  public record Weekly(
      LocalDate from,
      LocalDate to,
      PeriodTotals current,
      PeriodTotals previous,
      long pendingPayments,
      long lowStock,
      long outOfStock,
      String payable,
      String overdue) {}

  @Transactional(
      readOnly = true,
      isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
  public Weekly weekly(Jwt jwt, UUID business, LocalDate requested) {
    authorization.requireMembership(jwt, business, Set.of(BusinessRole.OWNER));
    LocalDate last =
        LocalDate.now(ZONE).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).minusWeeks(1);
    LocalDate week = requested == null ? last : requested;
    if (week.getYear() < 1970 || week.isAfter(last) || week.getDayOfWeek() != DayOfWeek.MONDAY)
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Choose a completed week beginning on Monday.");
    var attention =
        db.queryForMap(
            """
            select (select count(*) from customer_order where business_id=? and payment_status='SUBMITTED') payments,
              (select count(*) from product where business_id=? and not archived and not moderated and stock_quantity between 1 and 5) low,
              (select count(*) from product where business_id=? and not archived and not moderated and stock_quantity=0) unavailable,
              coalesce(sum(amount) filter(where status='PAYABLE'),0)::text payable,
              coalesce(sum(amount) filter(where status='PAYABLE' and due_on<(now() at time zone 'Africa/Douala')::date),0)::text overdue
            from agent_commission where business_id=?
            """,
            business,
            business,
            business,
            business);
    return new Weekly(
        week,
        week.plusDays(6),
        totals(business, week),
        totals(business, week.minusWeeks(1)),
        ((Number) attention.get("payments")).longValue(),
        ((Number) attention.get("low")).longValue(),
        ((Number) attention.get("unavailable")).longValue(),
        (String) attention.get("payable"),
        (String) attention.get("overdue"));
  }

  private PeriodTotals totals(UUID business, LocalDate week) {
    return db.queryForObject(
        "select count(*),count(*) filter(where order_status='COMPLETED'),(coalesce(sum(total_amount) filter(where payment_status='VERIFIED' and order_status<>'REJECTED'),0)-coalesce(sum(refunded_amount) filter(where order_status<>'REJECTED'),0))::text from customer_order where business_id=? and created_at>=? and created_at<?",
        (rs, n) -> new PeriodTotals(rs.getLong(1), rs.getLong(2), rs.getString(3)),
        business,
        week.atStartOfDay(ZONE).toOffsetDateTime(),
        week.plusWeeks(1).atStartOfDay(ZONE).toOffsetDateTime());
  }
}
