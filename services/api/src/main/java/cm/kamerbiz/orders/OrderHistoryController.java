package cm.kamerbiz.orders;

import cm.kamerbiz.business.BusinessMembershipAuthorizationService;
import cm.kamerbiz.business.BusinessRole;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Transactional(readOnly = true)
public class OrderHistoryController {
  private final JdbcTemplate jdbc;
  private final CustomerOrderRepository orders;
  private final BusinessMembershipAuthorizationService authorization;

  public OrderHistoryController(
      JdbcTemplate jdbc,
      CustomerOrderRepository orders,
      BusinessMembershipAuthorizationService authorization) {
    this.jdbc = jdbc;
    this.orders = orders;
    this.authorization = authorization;
  }

  @GetMapping("/api/v1/public/orders/track/{token}/history")
  public List<HistoryEntry> customer(
      @PathVariable String token, @RequestParam(defaultValue = "0") int page) {
    var order =
        orders
            .findByTrackingTokenHash(TrackingTokenHash.hash(token))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    return history(order, page);
  }

  @GetMapping("/api/v1/businesses/{businessId}/orders/{orderId}/history")
  public List<HistoryEntry> vendor(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID businessId,
      @PathVariable UUID orderId,
      @RequestParam(defaultValue = "0") int page) {
    authorization.requireMembership(jwt, businessId, Set.of(BusinessRole.values()));
    var order =
        orders
            .findByIdAndBusinessId(orderId, businessId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    return history(order, page);
  }

  private List<HistoryEntry> history(CustomerOrder order, int page) {
    if (page < 0 || page > 1_000_000) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    return jdbc.query(
        """
        select kind,status,occurred_at,amount from (
          select event_type kind,new_status status,created_at occurred_at,null::numeric amount,id
          from order_status_event where order_id=? and business_id=?
          union all select 'PAYMENT','SUBMITTED',submitted_at,amount,id from payment_submission where order_id=? and business_id=?
          union all select 'PAYMENT',status,reviewed_at,amount,id from payment_submission where order_id=? and business_id=? and reviewed_at is not null
          union all select case when amount=0 then 'RETURN' else 'REFUND' end,'RECORDED',recorded_at,amount,id from order_refund where order_id=? and business_id=?
        ) timeline order by occurred_at desc,id,kind,status limit 50 offset ?
        """,
        (rs, n) ->
            new HistoryEntry(
                rs.getString(1),
                rs.getString(2),
                rs.getTimestamp(3).toInstant(),
                rs.getBigDecimal(4)),
        order.getId(),
        order.getBusinessId(),
        order.getId(),
        order.getBusinessId(),
        order.getId(),
        order.getBusinessId(),
        order.getId(),
        order.getBusinessId(),
        page * 50);
  }

  public record HistoryEntry(String kind, String status, Instant occurredAt, BigDecimal amount) {}
}
