package cm.kamerbiz.agents;

import cm.kamerbiz.business.BusinessMembershipAuthorizationService;
import cm.kamerbiz.identity.IdentityService;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.HashSet;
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
public class CommissionService {
  private final JdbcClient db;
  private final AgentNetworkService agents;
  private final IdentityService identities;
  private final BusinessMembershipAuthorizationService memberships;

  public CommissionService(
      JdbcClient db,
      AgentNetworkService agents,
      BusinessMembershipAuthorizationService memberships,
      IdentityService identities) {
    this.db = db;
    this.agents = agents;
    this.memberships = memberships;
    this.identities = identities;
  }

  public record Commission(
      UUID id,
      UUID agentId,
      String agentName,
      String productName,
      String orderReference,
      String businessName,
      int quantity,
      String kind,
      BigDecimal value,
      BigDecimal basis,
      BigDecimal originalAmount,
      BigDecimal amount,
      String amountExact,
      String status,
      String payoutPhone,
      String payoutName,
      String businessPhone,
      boolean settled,
      String currency,
      String conditions,
      Instant clickedAt,
      LocalDate dueOn,
      boolean overdue) {}

  public record Payout(
      UUID id,
      UUID agentId,
      String businessName,
      String agentName,
      BigDecimal amount,
      String method,
      String reference,
      LocalDate paidOn,
      UUID[] commissionIds,
      String receiptStatus,
      String receiptReason,
      Instant receiptAt,
      int receiptRevision,
      boolean hasEvidence) {}

  public record PayoutRequest(
      @NotNull UUID agentId,
      @NotEmpty @Size(max = 100) List<@NotNull UUID> commissionIds,
      @NotNull @Positive @Digits(integer = 18, fraction = 0) BigDecimal amount,
      @NotNull @Pattern(regexp = "MTN_MOMO|ORANGE_MONEY|BANK|CASH") String method,
      @Size(max = 120) String reference,
      @NotNull LocalDate paidOn,
      @NotNull UUID requestKey) {}

  public record AgentBalance(
      UUID agentId,
      String agentName,
      BigDecimal pending,
      BigDecimal payable,
      BigDecimal paid,
      BigDecimal disputed,
      long payableCount,
      String overdue,
      LocalDate dueOn) {}

  public record Reason(@NotBlank @Size(max = 500) String reason) {}

  public record Metrics(
      long clicks,
      long measuredClicks,
      long convertedClicks,
      long attributedOrders,
      BigDecimal pending,
      BigDecimal payable,
      BigDecimal paid) {}

  private record Balance(UUID id, BigDecimal amount, String status) {}

  private static final String COMMISSIONS =
      """
      SELECT c.id,c.agent_id,coalesce(u.display_name,'') AS agent_name,i.product_name,o.reference AS order_reference,
        b.name AS business_name,c.quantity,c.kind,c.value,c.basis,c.original_amount,c.amount,c.amount::text AS amount_exact,c.status,
        ag.payout_phone,ag.payout_name,coalesce(nullif(b.phone,''),nullif(b.whatsapp,'')) AS business_phone,
        EXISTS (SELECT 1 FROM payout_item pi WHERE pi.commission_id=c.id) AS settled,c.currency,c.conditions,c.clicked_at,c.due_on,
        coalesce(c.status='PAYABLE' AND c.due_on<(now() AT TIME ZONE 'Africa/Douala')::date,false) AS overdue FROM agent_commission c JOIN customer_order_item i ON i.id=c.order_item_id
        JOIN customer_order o ON o.id=c.order_id JOIN user_account u ON u.id=c.agent_id
        JOIN business_account b ON b.id=c.business_id JOIN agent_profile ag ON ag.user_id=c.agent_id
      """;
  private static final String PAYOUTS =
      """
      SELECT p.id,p.agent_id,b.name AS business_name,coalesce(u.display_name,'') AS agent_name,p.amount,p.method,p.reference,p.paid_on,
          ARRAY(SELECT i.commission_id FROM payout_item i WHERE i.payout_id=p.id ORDER BY i.commission_id) AS commission_ids, p.receipt_status,p.receipt_reason,p.receipt_at,p.receipt_revision, EXISTS(SELECT 1 FROM agent_payout_evidence e WHERE e.payout_id=p.id) AS has_evidence
      FROM agent_payout p JOIN business_account b ON b.id=p.business_id JOIN user_account u ON u.id=p.agent_id
      """;
  private static final String PAGE = " ORDER BY c.created_at DESC,c.id LIMIT 50 OFFSET ?";
  private static final String PAYOUT_PAGE = " ORDER BY p.created_at DESC,p.id LIMIT 50 OFFSET ?";

  public List<Commission> agentCommissions(Jwt jwt, int page) {
    return agentCommissions(jwt, page, null);
  }

  public List<Commission> agentCommissions(Jwt jwt, int page, UUID focus) {
    return db.sql(
            COMMISSIONS + " WHERE c.agent_id=? AND c.id=coalesce(cast(? as uuid),c.id)" + PAGE)
        .params(agents.agentId(jwt), focus, AgentNetworkService.offset(page))
        .query(Commission.class)
        .list();
  }

  public List<Commission> vendorCommissions(Jwt jwt, UUID business, int page) {
    return vendorCommissions(jwt, business, page, null);
  }

  public List<Commission> vendorCommissions(Jwt jwt, UUID business, int page, UUID agent) {
    return vendorCommissions(jwt, business, page, agent, null);
  }

  public List<Commission> vendorCommissions(
      Jwt jwt, UUID business, int page, UUID agent, UUID focus) {
    memberships.requireMembership(jwt, business, AgentNetworkService.COMMISSION_OWNERS);
    return db.sql(
            COMMISSIONS
                + " WHERE c.business_id=:business AND c.agent_id=coalesce(cast(:agent as uuid),c.agent_id) AND c.id=coalesce(cast(:focus as uuid),c.id)"
                + " ORDER BY c.created_at DESC,c.id LIMIT 50 OFFSET :offset")
        .param("business", business)
        .param("agent", agent)
        .param("focus", focus)
        .param("offset", AgentNetworkService.offset(page))
        .query(Commission.class)
        .list();
  }

  public List<AgentBalance> vendorBalances(Jwt jwt, UUID business, int page) {
    memberships.requireMembership(jwt, business, AgentNetworkService.COMMISSION_OWNERS);
    return db.sql(
            """
            SELECT c.agent_id, coalesce(u.display_name,'') AS agent_name,
              coalesce(sum(c.amount) FILTER (WHERE c.status='PENDING'),0) AS pending,
              coalesce(sum(c.amount) FILTER (WHERE c.status='PAYABLE'),0) AS payable,
              coalesce(sum(pi.amount),0) AS paid,
              coalesce(sum(c.amount) FILTER (WHERE c.status='DISPUTED'),0) AS disputed,
              count(*) FILTER (WHERE c.status='PAYABLE' AND c.amount>0) AS payable_count,
              coalesce(sum(c.amount) FILTER (WHERE c.status='PAYABLE' AND c.due_on<(now() AT TIME ZONE 'Africa/Douala')::date),0)::text AS overdue,
              min(c.due_on) FILTER (WHERE c.status='PAYABLE') AS due_on
            FROM agent_commission c JOIN user_account u ON u.id=c.agent_id
            LEFT JOIN payout_item pi ON pi.commission_id=c.id
            WHERE c.business_id=:business GROUP BY c.agent_id,u.display_name
            ORDER BY coalesce(sum(c.amount) FILTER (WHERE c.status='PAYABLE' AND c.due_on<(now() AT TIME ZONE 'Africa/Douala')::date),0) DESC,payable DESC,c.agent_id LIMIT 50 OFFSET :offset
            """)
        .param("business", business)
        .param("offset", AgentNetworkService.offset(page))
        .query(AgentBalance.class)
        .list();
  }

  public List<Commission> payableBatch(Jwt jwt, UUID business, UUID agent) {
    memberships.requireMembership(jwt, business, AgentNetworkService.COMMISSION_OWNERS);
    return db.sql(
            COMMISSIONS
                + """
                WHERE c.business_id=? AND c.agent_id=? AND c.status='PAYABLE' AND c.amount>0
                ORDER BY c.due_on NULLS LAST,c.created_at,c.id LIMIT 100
                """)
        .params(business, agent)
        .query(Commission.class)
        .list();
  }

  public List<Payout> agentPayouts(Jwt jwt, int page) {
    return agentPayouts(jwt, page, null);
  }

  public List<Payout> agentPayouts(Jwt jwt, int page, UUID focus) {
    return db.sql(
            PAYOUTS + " WHERE p.agent_id=? AND p.id=coalesce(cast(? as uuid),p.id)" + PAYOUT_PAGE)
        .params(agents.agentId(jwt), focus, AgentNetworkService.offset(page))
        .query(CommissionService::payout)
        .list();
  }

  public List<Payout> vendorPayouts(Jwt jwt, UUID business, int page) {
    return vendorPayouts(jwt, business, page, null);
  }

  public List<Payout> vendorPayouts(Jwt jwt, UUID business, int page, UUID focus) {
    memberships.requireMembership(jwt, business, AgentNetworkService.COMMISSION_OWNERS);
    return db.sql(
            PAYOUTS
                + " WHERE p.business_id=? AND p.id=coalesce(cast(? as uuid),p.id)"
                + PAYOUT_PAGE)
        .params(business, focus, AgentNetworkService.offset(page))
        .query(CommissionService::payout)
        .list();
  }

  private static Payout payout(ResultSet row, int index) throws SQLException {
    java.sql.Array allocation = row.getArray("commission_ids");
    try {
      return new Payout(
          row.getObject("id", UUID.class),
          row.getObject("agent_id", UUID.class),
          row.getString("business_name"),
          row.getString("agent_name"),
          row.getBigDecimal("amount"),
          row.getString("method"),
          row.getString("reference"),
          row.getObject("paid_on", LocalDate.class),
          (UUID[]) allocation.getArray(),
          row.getString("receipt_status"),
          row.getString("receipt_reason"),
          row.getTimestamp("receipt_at") == null
              ? null
              : row.getTimestamp("receipt_at").toInstant(),
          row.getInt("receipt_revision"),
          row.getBoolean("has_evidence"));
    } finally {
      allocation.free();
    }
  }

  public Metrics metrics(Jwt jwt) {
    return db.sql(
            """
            SELECT (SELECT coalesce(sum(clicks),0) FROM referral_link WHERE agent_id=:agent) AS clicks,
              (SELECT coalesce(sum(measured_clicks),0) FROM referral_link WHERE agent_id=:agent) AS measured_clicks,
              count(DISTINCT c.click_id) FILTER (WHERE o.payment_status='VERIFIED' AND o.order_status='COMPLETED') AS converted_clicks,
              count(DISTINCT c.order_id) AS attributed_orders,
              coalesce(sum(c.amount) FILTER (WHERE c.status='PENDING'),0) AS pending,
              coalesce(sum(c.amount) FILTER (WHERE c.status='PAYABLE'),0) AS payable,
              (SELECT coalesce(sum(amount),0) FROM agent_payout WHERE agent_id=:agent) AS paid
            FROM agent_commission c JOIN customer_order o ON o.id=c.order_id WHERE c.agent_id=:agent
            """)
        .param("agent", agents.agentId(jwt))
        .query(Metrics.class)
        .single();
  }

  public record Performance(
      UUID id,
      String name,
      long clicks,
      long measuredClicks,
      long convertedClicks,
      long attributedOrders,
      long completedOrders,
      BigDecimal verifiedMerchandise,
      BigDecimal pending,
      BigDecimal payable,
      BigDecimal paid) {}

  public record Event(
      String status, String priorStatus, BigDecimal amount, String reason, Instant createdAt) {}

  private static final String EARNINGS =
      """
      count(DISTINCT c.order_id) AS attributed_orders,
      count(DISTINCT c.click_id) FILTER (WHERE o.order_status='COMPLETED' AND o.payment_status='VERIFIED') AS converted_clicks,
      coalesce(sum(c.basis-coalesce(r.refunded,0)) FILTER (WHERE o.payment_status='VERIFIED'),0) AS verified_merchandise,
      count(DISTINCT c.order_id) FILTER (WHERE o.order_status='COMPLETED' AND o.payment_status='VERIFIED') AS completed_orders,
      coalesce(sum(c.amount) FILTER (WHERE c.status='PENDING'),0) AS pending,
      coalesce(sum(c.amount) FILTER (WHERE c.status='PAYABLE'),0) AS payable,coalesce(sum(pi.amount),0) AS paid
      """;
  private static final String EARNING_JOINS =
      """
      LEFT JOIN customer_order o ON o.id=c.order_id LEFT JOIN payout_item pi ON pi.commission_id=c.id
      LEFT JOIN LATERAL (SELECT sum(amount) AS refunded FROM order_refund WHERE order_item_id=c.order_item_id) r ON true
      """;
  private static final String RANKING =
      " ORDER BY completed_orders DESC, attributed_orders DESC,id LIMIT 50 OFFSET :offset";

  public record PromotedProduct(
      UUID id,
      String name,
      String category,
      String businessName,
      String storeSlug,
      String referralUrl,
      boolean available,
      String kind,
      BigDecimal value,
      String conditions,
      int attributionDays,
      long recentClicks,
      long previousClicks,
      boolean trafficComparisonReady,
      long clicks,
      long measuredClicks,
      long convertedClicks,
      long attributedOrders,
      long completedOrders,
      BigDecimal verifiedMerchandise,
      BigDecimal pending,
      BigDecimal payable,
      BigDecimal paid) {}

  public List<PromotedProduct> agentPerformance(Jwt jwt, int page) {
    return agentPerformance(jwt, page, "", "", "", "ALL", "orders");
  }

  public List<PromotedProduct> agentPerformance(
      Jwt jwt,
      int page,
      String q,
      String category,
      String vendor,
      String availability,
      String sort) {
    String ordering =
        switch (sort) {
          case "orders" -> "completed_orders DESC, attributed_orders DESC,id";
          case "clicks" -> "clicks DESC,id";
          case "earnings" -> "(payable+paid) DESC,id";
          case "name" -> "lower(name),id";
          default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid sort.");
        };
    if (!List.of("ALL", "AVAILABLE", "UNAVAILABLE").contains(availability)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid availability.");
    }
    return db.sql(
            "WITH promotions AS (SELECT p.id,p.name,p.category,b.name AS business_name,b.slug AS store_slug,"
                + "'/api/v1/public/referrals/'||l.token AS referral_url,"
                + "coalesce(("
                + agents.eligible()
                + "),false) AS available,pr.kind,pr.value,pr.conditions,"
                + "30 AS attribution_days,t.recent_clicks,t.previous_clicks,"
                + "((l.traffic_started_at AT TIME ZONE 'Africa/Douala')::date < "
                + "(statement_timestamp() AT TIME ZONE 'Africa/Douala')::date-14) AS traffic_comparison_ready,"
                + "l.clicks,l.measured_clicks,"
                + EARNINGS
                + """
                FROM referral_link l JOIN product p ON p.id=l.product_id
                JOIN business_account b ON b.id=p.business_id
                LEFT JOIN LATERAL (
                  SELECT coalesce(sum(d.clicks) FILTER (WHERE d.day>=clock.today-7),0) AS recent_clicks,
                    coalesce(sum(d.clicks) FILTER (WHERE d.day<clock.today-7),0) AS previous_clicks
                  FROM referral_daily_traffic d
                  CROSS JOIN (SELECT (statement_timestamp() AT TIME ZONE 'Africa/Douala')::date AS today) clock
                  WHERE d.token=l.token AND d.day>=clock.today-14 AND d.day<clock.today
                ) t ON true
                LEFT JOIN product_promotion pr ON pr.product_id=p.id
                LEFT JOIN agent_commission c ON c.token=l.token
                """
                + EARNING_JOINS
                + " WHERE l.agent_id=:agent GROUP BY p.id,b.id,pr.product_id,l.token,l.clicks,l.measured_clicks,t.recent_clicks,t.previous_clicks"
                + """
                ) SELECT * FROM promotions
                WHERE (:q='' OR strpos(lower(name||' '||business_name),lower(:q))>0)
                  AND (:category='' OR lower(btrim(category))=lower(:category))
                  AND (:vendor='' OR store_slug=:vendor)
                  AND (:availability='ALL' OR available=(:availability='AVAILABLE'))
                ORDER BY
                """
                + ordering
                + " LIMIT 50 OFFSET :offset")
        .param("agent", agents.agentId(jwt))
        .param("q", q.strip())
        .param("category", category.strip())
        .param("vendor", vendor.strip())
        .param("availability", availability)
        .param("offset", AgentNetworkService.offset(page))
        .query(PromotedProduct.class)
        .list();
  }

  public record PromotionVendor(String slug, String name) {}

  public record PromotionFilters(List<String> categories, List<PromotionVendor> vendors) {}

  public PromotionFilters promotionFilters(Jwt jwt) {
    UUID agent = agents.agentId(jwt);
    var categories =
        db.sql(
                """
                SELECT min(btrim(p.category)) FROM referral_link l JOIN product p ON p.id=l.product_id
                WHERE l.agent_id=? AND nullif(btrim(p.category),'') IS NOT NULL
                GROUP BY lower(btrim(p.category)) ORDER BY lower(btrim(p.category))
                """)
            .param(agent)
            .query(String.class)
            .list();
    var vendors =
        db.sql(
                """
                SELECT DISTINCT b.slug,b.name FROM referral_link l JOIN product p ON p.id=l.product_id
                JOIN business_account b ON b.id=p.business_id WHERE l.agent_id=? ORDER BY b.name,b.slug
                """)
            .param(agent)
            .query(PromotionVendor.class)
            .list();
    return new PromotionFilters(categories, vendors);
  }

  public record DailyTraffic(LocalDate day, Long clicks) {}

  public List<DailyTraffic> promotionTraffic(Jwt jwt, UUID product) {
    UUID agent = agents.agentId(jwt);
    boolean owned =
        db.sql("SELECT EXISTS(SELECT 1 FROM referral_link WHERE agent_id=? AND product_id=?)")
            .params(agent, product)
            .query(Boolean.class)
            .single();
    if (!owned) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Promotion not found.");
    return db.sql(
            """
            SELECT dates.day::date AS day,
              CASE WHEN dates.day::date>(l.traffic_started_at AT TIME ZONE 'Africa/Douala')::date
                THEN coalesce(d.clicks,0) ELSE NULL END AS clicks
            FROM referral_link l
            CROSS JOIN generate_series(
              (statement_timestamp() AT TIME ZONE 'Africa/Douala')::date-14,
              (statement_timestamp() AT TIME ZONE 'Africa/Douala')::date-1,interval '1 day') dates(day)
            LEFT JOIN referral_daily_traffic d ON d.token=l.token AND d.day=dates.day::date
            WHERE l.agent_id=? AND l.product_id=? ORDER BY dates.day
            """)
        .params(agent, product)
        .query(DailyTraffic.class)
        .list();
  }

  public List<Performance> vendorPerformance(Jwt jwt, UUID business, int page) {
    memberships.requireMembership(jwt, business, AgentNetworkService.COMMISSION_OWNERS);
    return db.sql(
            """
            WITH traffic AS (
              SELECT l.agent_id,sum(l.clicks) AS clicks,sum(l.measured_clicks) AS measured_clicks FROM referral_link l
              JOIN product p ON p.id=l.product_id WHERE p.business_id=:business GROUP BY l.agent_id)
            SELECT u.id,coalesce(u.display_name,'') AS name,t.clicks,t.measured_clicks,
            """
                + EARNINGS
                + """
                FROM traffic t JOIN user_account u ON u.id=t.agent_id
                LEFT JOIN agent_commission c ON c.agent_id=u.id AND c.business_id=:business
                """
                + EARNING_JOINS
                + " GROUP BY u.id,t.clicks,t.measured_clicks"
                + RANKING)
        .param("business", business)
        .param("offset", AgentNetworkService.offset(page))
        .query(Performance.class)
        .list();
  }

  public List<Event> agentHistory(Jwt jwt, UUID id, int page) {
    UUID agent = agents.agentId(jwt);
    return history(
        db.sql("SELECT id FROM agent_commission WHERE agent_id=? AND id=?").params(agent, id),
        page);
  }

  public List<Event> vendorHistory(Jwt jwt, UUID business, UUID id, int page) {
    memberships.requireMembership(jwt, business, AgentNetworkService.COMMISSION_OWNERS);
    return history(
        db.sql("SELECT id FROM agent_commission WHERE business_id=? AND id=?").params(business, id),
        page);
  }

  private List<Event> history(JdbcClient.StatementSpec scoped, int page) {
    UUID id = scoped.query(UUID.class).optional().orElseThrow(AgentNetworkService::missing);
    return db.sql(
            """
            SELECT status,prior_status,amount,reason,created_at FROM commission_event
            WHERE commission_id=? ORDER BY id DESC LIMIT 50 OFFSET ?
            """)
        .params(id, AgentNetworkService.offset(page))
        .query(Event.class)
        .list();
  }

  public Payout recordPayout(Jwt jwt, UUID business, PayoutRequest request) {
    UUID actor =
        memberships
            .requireMembership(jwt, business, AgentNetworkService.COMMISSION_OWNERS)
            .getUser()
            .getId();
    if (request.paidOn().isAfter(LocalDate.now(ZoneId.of("Africa/Douala")))
        || new HashSet<>(request.commissionIds()).size() != request.commissionIds().size()) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Invalid date or repeated commission.");
    }
    String paymentReference =
        request.reference() == null || request.reference().isBlank()
            ? "KB-PAYOUT-" + request.requestKey()
            : request.reference().strip();
    // Serialize same-business payout keys before inspecting receipts. Lock commission rows in
    // stable order
    // to serialize with refunds and disputes across independent transactions.
    db.sql("SELECT id FROM business_account WHERE id=? FOR NO KEY UPDATE")
        .param(business)
        .query(UUID.class)
        .single();
    var prior =
        db.sql(PAYOUTS + " WHERE p.business_id=? AND p.request_key=?")
            .params(business, request.requestKey())
            .query(CommissionService::payout)
            .optional();
    if (prior.isPresent()) {
      Payout p = prior.get();
      if (p.agentId().equals(request.agentId())
          && p.amount().compareTo(request.amount()) == 0
          && p.method().equals(request.method())
          && p.reference().equals(paymentReference)
          && p.paidOn().equals(request.paidOn())
          && new HashSet<>(Arrays.asList(p.commissionIds()))
              .equals(new HashSet<>(request.commissionIds()))) return p;
      throw conflict("Payout request key already used.");
    }
    List<Balance> balances =
        db.sql(
                """
                SELECT id,amount,status FROM agent_commission
                WHERE business_id=:business AND agent_id=:agent AND id IN (:ids) ORDER BY id FOR UPDATE
                """)
            .param("business", business)
            .param("agent", request.agentId())
            .param("ids", request.commissionIds())
            .query(Balance.class)
            .list();
    if (balances.size() != request.commissionIds().size()) throw AgentNetworkService.missing();
    if (balances.stream().anyMatch(c -> !c.status().equals("PAYABLE") || c.amount().signum() <= 0)
        || balances.stream()
                .map(Balance::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .compareTo(request.amount())
            != 0) throw conflict("Select payable commissions matching the exact external payment.");
    UUID payout =
        db.sql(
                """
                INSERT INTO agent_payout(business_id,agent_id,amount,method,reference,paid_on,request_key,recorded_by)
                VALUES(?,?,?,?,?,?,?,?) ON CONFLICT (business_id,method,reference) DO NOTHING RETURNING id
                """)
            .params(
                business,
                request.agentId(),
                request.amount(),
                request.method(),
                paymentReference,
                request.paidOn(),
                request.requestKey(),
                actor)
            .query(UUID.class)
            .optional()
            .orElseThrow(() -> conflict("Payment reference already recorded."));
    db.sql(
            """
            INSERT INTO payout_item(commission_id,business_id,agent_id,payout_id,amount)
            SELECT id,business_id,agent_id,:payout,amount FROM agent_commission WHERE id IN (:ids)
            """)
        .param("payout", payout)
        .param("ids", request.commissionIds())
        .update();
    db.sql(
            """
            WITH paid AS (UPDATE agent_commission SET status='PAID' WHERE id IN (:ids) RETURNING id,amount)
            INSERT INTO commission_event(commission_id,prior_status,status,amount,actor_id,reason)
            SELECT id,'PAYABLE','PAID',amount,:actor,'VENDOR_RECORDED_PAYOUT' FROM paid
            """)
        .param("ids", request.commissionIds())
        .param("actor", actor)
        .update();
    return db.sql(PAYOUTS + " WHERE p.id=?")
        .param(payout)
        .query(CommissionService::payout)
        .single();
  }

  public void dispute(Jwt jwt, UUID id, String reason) {
    UUID actor = agents.agentId(jwt);
    openDispute(
        id,
        actor,
        reason,
        db.sql("SELECT status FROM agent_commission WHERE id=? AND agent_id=? FOR UPDATE")
            .params(id, actor));
  }

  public void vendorDispute(Jwt jwt, UUID business, UUID id, String reason) {
    UUID actor =
        memberships
            .requireMembership(jwt, business, AgentNetworkService.COMMISSION_OWNERS)
            .getUser()
            .getId();
    openDispute(
        id,
        actor,
        reason,
        db.sql("SELECT status FROM agent_commission WHERE id=? AND business_id=? FOR UPDATE")
            .params(id, business));
  }

  private void openDispute(UUID id, UUID actor, String reason, JdbcClient.StatementSpec scoped) {
    String prior = scoped.query(String.class).optional().orElseThrow(AgentNetworkService::missing);
    if (prior.equals("DISPUTED")) throw conflict("Already disputed.");
    transition(id, prior, "DISPUTED", actor, reason);
  }

  private UUID administrator(Jwt jwt) {
    var user = identities.synchronize(jwt);
    if (!identities.isPlatformAdmin(user))
      throw new AccessDeniedException("Administrator required.");
    return user.getId();
  }

  public List<Event> adminHistory(Jwt jwt, UUID id, int page) {
    administrator(jwt);
    return history(db.sql("SELECT id FROM agent_commission WHERE id=?").param(id), page);
  }

  public void resolve(Jwt jwt, UUID id, String reason) {
    UUID actor = administrator(jwt);
    // Refund and fulfilment transactions lock the parent order before touching the commission.
    // Re-read order state in a fresh statement after obtaining the same lock.
    db.sql(
            """
            SELECT o.id FROM customer_order o JOIN agent_commission c ON c.order_id=o.id
            WHERE c.id=? FOR UPDATE OF o
            """)
        .param(id)
        .query(UUID.class)
        .optional()
        .orElseThrow(AgentNetworkService::missing);
    var status =
        db.sql(
                """
                SELECT CASE WHEN c.amount=0 OR o.order_status IN ('CANCELLED','EXPIRED','REJECTED') THEN 'REVERSED'
                    WHEN pi.commission_id IS NOT NULL THEN 'PAID'
                    WHEN o.payment_status='VERIFIED' AND o.order_status='COMPLETED' AND o.fulfilment_status IN ('COMPLETED','DELIVERED')
                        THEN 'PAYABLE' ELSE 'PENDING' END
                FROM agent_commission c JOIN customer_order o ON o.id=c.order_id
                LEFT JOIN payout_item pi ON pi.commission_id=c.id
                WHERE c.id=? AND c.status='DISPUTED' FOR UPDATE OF c
                """)
            .param(id)
            .query(String.class)
            .optional()
            .orElseThrow(() -> conflict("No open dispute."));
    transition(id, "DISPUTED", status, actor, reason);
  }

  private void transition(UUID id, String prior, String next, UUID actor, String reason) {
    db.sql(
            """
            WITH updated AS (
              UPDATE agent_commission SET status=?,amount=CASE WHEN ?='REVERSED' THEN 0 ELSE amount END
              WHERE id=? RETURNING id,status,amount)
            INSERT INTO commission_event(commission_id,prior_status,status,amount,actor_id,reason)
            SELECT id,?,status,amount,?,? FROM updated
            """)
        .params(next, next, id, prior, actor, reason.strip())
        .update();
  }

  private static ResponseStatusException conflict(String message) {
    return new ResponseStatusException(HttpStatus.CONFLICT, message);
  }
}
