package cm.kamerbiz.customers;

import cm.kamerbiz.business.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/businesses/{business}/customers")
public class CustomerController {
  private final JdbcTemplate db;
  private final BusinessMembershipAuthorizationService auth;
  private static final ZoneId ZONE = ZoneId.of("Africa/Douala");

  public CustomerController(JdbcTemplate db, BusinessMembershipAuthorizationService auth) {
    this.db = db;
    this.auth = auth;
  }

  private UUID owner(Jwt jwt, UUID business) {
    return auth.requireMembership(jwt, business, Set.of(BusinessRole.OWNER)).getUser().getId();
  }

  public enum Segment {
    ALL,
    FIRST,
    RETURNING,
    DUE
  }

  public record Page(List<Map<String, Object>> entries, boolean hasNext) {}

  @GetMapping
  public Page list(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @RequestParam(defaultValue = "ALL") Segment segment,
      @RequestParam(defaultValue = "") String search,
      @RequestParam(defaultValue = "0") int page) {
    owner(jwt, business);
    if (page < 0 || search.length() > 160)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    var rows =
        db.queryForList(
            """
            select customer_id as id,name,phone,purchases,spend,last_purchase,due,shared_phone,opted_in from crm_customer
            where business_id=? and (strpos(lower(name),lower(?))>0 or strpos(phone,?)>0)
            and (case ? when 'FIRST' then purchases=1 when 'RETURNING' then purchases>1 when 'DUE' then due else true end)
            order by last_purchase desc nulls last,customer_id limit 26 offset ?
            """,
            business,
            search.trim(),
            search.trim(),
            segment.name(),
            (long) page * 25);
    return new Page(rows.subList(0, Math.min(25, rows.size())), rows.size() > 25);
  }

  private Map<String, Object> contact(UUID business, UUID customer) {
    return db
        .queryForList(
            "select * from crm_customer where business_id=? and customer_id=?", business, customer)
        .stream()
        .findFirst()
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }

  private void lock(UUID business) {
    db.queryForObject(
        "select id from business_account where id=? for update", UUID.class, business);
  }

  public record Details(
      Map<String, Object> customer, List<Map<String, Object>> orders, boolean hasNext) {}

  @GetMapping("/{customer}")
  public Details details(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @PathVariable UUID customer,
      @RequestParam(defaultValue = "0") int page) {
    owner(jwt, business);
    if (page < 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    var customerData = contact(business, customer);
    var orders =
        db.queryForList(
            """
            select o.id,o.reference,o.created_at,o.order_status,o.total_amount,o.refunded_amount,
              (select string_agg(i.quantity::text || ' × ' || i.product_name, ', ' order by i.id) from customer_order_item i where i.order_id=o.id) products
            from crm_order o where o.business_id=? and o.customer_id=? order by o.created_at desc,o.id limit 26 offset ?
            """,
            business,
            customer,
            (long) page * 25);
    return new Details(
        customerData, orders.subList(0, Math.min(25, orders.size())), orders.size() > 25);
  }

  public record Correction(
      @NotBlank @Size(max = 160) String name, @NotBlank @Size(max = 32) String phone) {}

  @PutMapping("/{customer}/orders/{order}/contact")
  @Transactional
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void correct(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @PathVariable UUID customer,
      @PathVariable UUID order,
      @Valid @RequestBody Correction value) {
    owner(jwt, business);
    lock(business);
    if (db.queryForObject("select crm_phone(?)", String.class, value.phone) == null)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    if (db.update(
            """
            insert into customer_order_contact(order_id,name,phone) select id,?,? from crm_order where id=? and business_id=? and customer_id=?
            on conflict(order_id) do update set name=excluded.name,phone=excluded.phone
            """,
            value.name.trim(),
            value.phone.trim(),
            order,
            business,
            customer)
        != 1) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
  }

  public record Preference(boolean allowed, @NotBlank @Size(max = 200) String source) {}

  @PutMapping("/{customer}/whatsapp-preference")
  @Transactional
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void preference(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @PathVariable UUID customer,
      @Valid @RequestBody Preference value) {
    UUID actor = owner(jwt, business);
    lock(business);
    var row = contact(business, customer);
    if (row.get("phone") == null || value.allowed && Boolean.TRUE.equals(row.get("shared_phone")))
      throw new ResponseStatusException(HttpStatus.CONFLICT);
    db.update(
        """
        insert into customer_contact_preference(business_id,phone,customer_id,allowed,source,actor_id) values(?,?,?,?,?,?)
        on conflict(business_id,phone) do update set customer_id=excluded.customer_id,allowed=excluded.allowed,source=excluded.source,actor_id=excluded.actor_id,recorded_at=now()
        """,
        business,
        row.get("phone"),
        customer,
        value.allowed,
        value.source.trim(),
        actor);
  }

  public record Cadence(@Min(1) @Max(365) int days) {}

  @PutMapping("/follow-up-days")
  @Transactional
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void cadence(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @Valid @RequestBody Cadence value) {
    owner(jwt, business);
    lock(business);
    db.update("update business_account set follow_up_days=? where id=?", value.days, business);
  }

  public enum Action {
    CONTACTED,
    DISMISSED
  }

  @PostMapping("/{customer}/follow-ups")
  @Transactional
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void followUp(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @PathVariable UUID customer,
      @RequestParam Action action) {
    UUID actor = owner(jwt, business);
    lock(business);
    var person = contact(business, customer);
    if (!Boolean.TRUE.equals(person.get("due")))
      throw new ResponseStatusException(HttpStatus.CONFLICT);
    db.update(
        "insert into customer_follow_up(business_id,customer_id,phone,actor_id,action) values(?,?,?,?,?)",
        business,
        customer,
        person.get("phone"),
        actor,
        action.name());
  }

  @GetMapping("/insights")
  public Map<String, Object> insights(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @RequestParam(required = false) YearMonth month) {
    owner(jwt, business);
    YearMonth period = month == null ? YearMonth.now(ZONE) : month;
    if (period.getYear() < 1970 || period.getYear() > 9998)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    return db.queryForMap(
        """
        with ranked as (select o.*,row_number() over(partition by customer_id order by completed_at,id) as purchase_number
          from crm_order o where business_id=? and completed_at is not null), period_orders as (
          select * from ranked where completed_at>=? and completed_at<?)
        select count(distinct customer_id) buyers,count(distinct customer_id) filter(where purchase_number>1) as "returning",
          count(*) filter(where purchase_number=2) second_purchases,
          coalesce(sum(total_amount-refunded_amount) filter(where exists(select 1 from customer_follow_up f
            where f.business_id=p.business_id and f.customer_id=p.customer_id and f.action='CONTACTED'
            and f.recorded_at<p.created_at and f.recorded_at>=p.created_at-interval '30 days')),0) follow_up_revenue,
          (select follow_up_days from business_account where id=?) follow_up_days
        from period_orders p
        """,
        business,
        period.atDay(1).atStartOfDay(ZONE).toOffsetDateTime(),
        period.plusMonths(1).atDay(1).atStartOfDay(ZONE).toOffsetDateTime(),
        business);
  }
}
