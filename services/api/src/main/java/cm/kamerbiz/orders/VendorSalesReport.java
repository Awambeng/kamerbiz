package cm.kamerbiz.orders;

import cm.kamerbiz.business.BusinessMembershipAuthorizationService;
import cm.kamerbiz.business.BusinessRole;
import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class VendorSalesReport {
  private final JdbcTemplate jdbc;
  private final BusinessMembershipAuthorizationService authorization;

  public VendorSalesReport(
      JdbcTemplate jdbc, BusinessMembershipAuthorizationService authorization) {
    this.jdbc = jdbc;
    this.authorization = authorization;
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Summary summary(Jwt jwt, UUID businessId) {
    return summary(jwt, businessId, Period.ALL);
  }

  public enum Period {
    DAY,
    WEEK,
    MONTH,
    ALL
  }

  static final ZoneId SALES_ZONE = ZoneId.of("Africa/Douala");

  record Range(OffsetDateTime start, OffsetDateTime end) {}

  static Range range(Period period, LocalDate today) {
    LocalDate start =
        switch (period) {
          case DAY -> today;
          case WEEK -> today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
          case MONTH -> today.withDayOfMonth(1);
          case ALL -> LocalDate.of(1970, 1, 1);
        };
    LocalDate end =
        switch (period) {
          case DAY -> start.plusDays(1);
          case WEEK -> start.plusWeeks(1);
          case MONTH -> start.plusMonths(1);
          case ALL -> LocalDate.of(9999, 1, 1);
        };
    return new Range(
        start.atStartOfDay(SALES_ZONE).toOffsetDateTime(),
        end.atStartOfDay(SALES_ZONE).toOffsetDateTime());
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Summary summary(Jwt jwt, UUID businessId, Period period) {
    return summary(jwt, businessId, period, null);
  }

  @GetMapping("/api/v1/businesses/{businessId}/sales-summary")
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Summary summary(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID businessId,
      @RequestParam(defaultValue = "ALL") Period period,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
          LocalDate date) {
    if (date != null && (date.getYear() < 1970 || date.getYear() > 9998)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Date outside the report range.");
    }
    var range = range(period, date == null ? LocalDate.now(SALES_ZONE) : date);
    authorization.requireMembership(jwt, businessId, Set.of(BusinessRole.values()));
    List<PaymentCount> payments =
        jdbc.query(
            """
            select payment_status, count(*) from customer_order where business_id = ? and created_at >= ? and created_at < ? group by payment_status order by payment_status
            """,
            (rs, n) -> new PaymentCount(rs.getString(1), rs.getLong(2)),
            businessId,
            range.start(),
            range.end());
    List<TopProduct> top =
        jdbc.query(
            """
            with refunds as (
              select order_item_id, sum(amount) amount, sum(returned_quantity) units
              from order_refund where business_id = ? and order_item_id is not null group by order_item_id
            )
            select p.id, p.name, sum(i.quantity-coalesce(r.units,0)) units, sum(i.line_total-coalesce(r.amount,0)) revenue
            from customer_order o join customer_order_item i on i.order_id = o.id
            join product p on p.id = i.product_id left join refunds r on r.order_item_id = i.id
            where o.business_id = ? and o.payment_status = 'VERIFIED' and o.created_at >= ? and o.created_at < ?
            group by p.id,p.name having sum(i.line_total-coalesce(r.amount,0)) > 0
            order by revenue desc,units desc,p.id limit 10
            """,
            (rs, n) ->
                new TopProduct(
                    rs.getObject(1, UUID.class),
                    rs.getString(2),
                    rs.getLong(3),
                    rs.getBigDecimal(4)),
            businessId,
            businessId,
            range.start(),
            range.end());
    return jdbc.queryForObject(
        """
        with inventory as (
          select coalesce(sum(stock_quantity),0) units,
            count(*) filter (where stock_quantity=0) unavailable,
            count(*) filter (where stock_quantity between 1 and 5) low
          from product where business_id = ? and not archived and not moderated
        ), totals as (
          select count(*) orders, count(*) filter (where order_status='COMPLETED') completed,
            count(*) filter (where payment_status='VERIFIED') verified,
            coalesce(sum(total_amount) filter (where payment_status='VERIFIED'),0) gross,
            coalesce(sum(refunded_amount),0) refunds,
            coalesce(round(avg(total_amount-refunded_amount) filter (where payment_status='VERIFIED'),2),0) average_value
          from customer_order where business_id = ? and created_at >= ? and created_at < ?
        )
        select orders,completed,verified,gross,refunds,gross-refunds net,average_value,units,unavailable,low from totals cross join inventory
        """,
        (rs, n) ->
            new Summary(
                rs.getLong("orders"),
                rs.getLong("completed"),
                rs.getLong("verified"),
                rs.getBigDecimal("gross"),
                rs.getBigDecimal("refunds"),
                rs.getBigDecimal("net"),
                rs.getBigDecimal("average_value"),
                rs.getLong("units"),
                rs.getLong("unavailable"),
                rs.getLong("low"),
                top,
                payments),
        businessId,
        businessId,
        range.start(),
        range.end());
  }

  public record PendingPayments(long count) {}

  @GetMapping("/api/v1/businesses/{businessId}/payments/pending-count")
  public PendingPayments pendingPayments(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID businessId) {
    authorization.requireMembership(jwt, businessId, Set.of(BusinessRole.values()));
    return new PendingPayments(
        jdbc.queryForObject(
            "select count(*) from customer_order where business_id=? and payment_status='SUBMITTED'",
            Long.class,
            businessId));
  }

  @GetMapping("/api/v1/businesses/{businessId}/overview")
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Overview overview(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID businessId) {
    authorization.requireMembership(jwt, businessId, Set.of(BusinessRole.values()));
    var recentOrders =
        jdbc.query(
            """
            select id,reference,customer_name,order_status,fulfilment_status,payment_status,total_amount,created_at
            from customer_order where business_id=? order by created_at desc,id limit 5
            """,
            (rs, n) ->
                new RecentOrder(
                    rs.getObject("id", UUID.class),
                    rs.getString("reference"),
                    rs.getString("customer_name"),
                    rs.getString("order_status"),
                    rs.getString("fulfilment_status"),
                    rs.getString("payment_status"),
                    rs.getBigDecimal("total_amount"),
                    rs.getTimestamp("created_at").toInstant()),
            businessId);
    var attentionProducts =
        jdbc.query(
            """
            select id,name,stock_quantity from product where business_id=? and not archived and not moderated
            and stock_quantity<=5 order by stock_quantity,updated_at desc,id limit 5
            """,
            (rs, n) ->
                new StockAlert(
                    rs.getObject("id", UUID.class),
                    rs.getString("name"),
                    rs.getInt("stock_quantity")),
            businessId);
    return jdbc.queryForObject(
        """
        select count(*) filter (where order_status='NEW') new_orders,count(*) filter (where order_status='ACCEPTED') active_orders,
          count(*) filter (where payment_status='SUBMITTED') pending_payments,
          coalesce(sum(total_amount) filter (where payment_status='VERIFIED' and created_at>=now()-interval '30 days'),0) period_sales,
          (select count(*) from product where business_id=? and not archived and not moderated and stock_quantity<=5) inventory_alerts
        from customer_order where business_id=?
        """,
        (rs, n) ->
            new Overview(
                rs.getLong("new_orders"),
                rs.getLong("active_orders"),
                rs.getLong("pending_payments"),
                rs.getLong("inventory_alerts"),
                rs.getBigDecimal("period_sales"),
                recentOrders,
                attentionProducts),
        businessId,
        businessId);
  }

  public record RecentOrder(
      UUID id,
      String reference,
      String customerName,
      String status,
      String fulfilmentStatus,
      String paymentStatus,
      BigDecimal total,
      java.time.Instant createdAt) {}

  public record StockAlert(UUID id, String name, int stockQuantity) {}

  public record Overview(
      long newOrders,
      long activeOrders,
      long pendingPayments,
      long inventoryAlerts,
      BigDecimal periodSales,
      List<RecentOrder> recentOrders,
      List<StockAlert> attentionProducts) {}

  public record PaymentCount(String status, long count) {}

  public record TopProduct(UUID productId, String name, long units, BigDecimal revenue) {}

  public record Summary(
      long orderCount,
      long completedCount,
      long verifiedCount,
      BigDecimal grossRevenue,
      BigDecimal refundedAmount,
      BigDecimal netRevenue,
      BigDecimal averageOrderValue,
      long inStockUnits,
      long unavailableProducts,
      long lowStockProducts,
      List<TopProduct> topProducts,
      List<PaymentCount> payments) {}
}
