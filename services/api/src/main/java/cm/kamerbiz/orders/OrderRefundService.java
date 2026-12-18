package cm.kamerbiz.orders;

import cm.kamerbiz.business.BusinessMembershipAuthorizationService;
import cm.kamerbiz.business.BusinessRole;
import cm.kamerbiz.catalog.ProductRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.server.ResponseStatusException;

@Service
@Validated
public class OrderRefundService {
  private static final Set<BusinessRole> REVIEWERS =
      Set.of(BusinessRole.OWNER, BusinessRole.MANAGER);
  private static final RowMapper<Refund> ROW =
      (rs, i) ->
          new Refund(
              rs.getObject("id", UUID.class),
              rs.getObject("order_item_id", UUID.class),
              rs.getBigDecimal("amount"),
              rs.getInt("returned_quantity"),
              rs.getString("reference"),
              rs.getString("reason"),
              rs.getTimestamp("recorded_at").toInstant(),
              rs.getObject("request_key", UUID.class));

  private final BusinessMembershipAuthorizationService authorization;
  private final CustomerOrderRepository orders;
  private final CustomerOrderItemRepository items;
  private final OrderStatusEventRepository events;
  private final ProductRepository products;
  private final JdbcTemplate jdbc;

  public OrderRefundService(
      BusinessMembershipAuthorizationService authorization,
      CustomerOrderRepository orders,
      CustomerOrderItemRepository items,
      OrderStatusEventRepository events,
      ProductRepository products,
      JdbcTemplate jdbc) {
    this.authorization = authorization;
    this.orders = orders;
    this.items = items;
    this.events = events;
    this.products = products;
    this.jdbc = jdbc;
  }

  @Transactional(readOnly = true)
  public List<Refund> history(Jwt jwt, UUID businessId, UUID orderId) {
    authorization.requireMembership(jwt, businessId, REVIEWERS);
    orders
        .findByIdAndBusinessId(orderId, businessId)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    return history(businessId, orderId);
  }

  private List<Refund> history(UUID businessId, UUID orderId) {
    return jdbc.query(
        "select * from order_refund where business_id = ? and order_id = ? order by recorded_at desc, id",
        ROW,
        businessId,
        orderId);
  }

  @Transactional
  public Refund record(Jwt jwt, UUID businessId, UUID orderId, @Valid RefundRequest request) {
    var member = authorization.requireMembership(jwt, businessId, REVIEWERS);
    if (!member.canRefund())
      throw new org.springframework.security.access.AccessDeniedException("Refund access denied.");
    var actor = member.getUser().getId();
    CustomerOrder order =
        orders
            .findForUpdate(orderId, businessId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    if (!"VERIFIED".equals(order.getPaymentStatus())) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "Only verified payments can be refunded.");
    }
    if (request.amount().signum() == 0 && request.returnedQuantity() == 0) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Enter a refund amount or returned quantity.");
    }
    var history = history(businessId, orderId);
    String reference = request.reference().trim();
    String reason = request.reason().trim();
    var replay =
        history.stream().filter(row -> row.requestKey().equals(request.requestKey())).findFirst();
    if (replay.isPresent()) {
      var row = replay.get();
      if (Objects.equals(row.orderItemId(), request.orderItemId())
          && row.amount().compareTo(request.amount()) == 0
          && row.returnedQuantity() == request.returnedQuantity()
          && row.reference().equals(reference)
          && row.reason().equals(reason)) {
        return row;
      }
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Refund request key already used.");
    }

    var lines = items.findAllByOrderId(orderId);
    var line =
        request.orderItemId() == null
            ? null
            : lines.stream()
                .filter(item -> item.getId().equals(request.orderItemId()))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    var lineRefunds =
        history.stream()
            .filter(row -> Objects.equals(row.orderItemId(), request.orderItemId()))
            .toList();
    if (lineRefunds.stream().anyMatch(row -> row.reference().equalsIgnoreCase(reference))) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "Transfer already recorded for this line.");
    }
    BigDecimal charged =
        line == null
            ? order
                .getTotalAmount()
                .subtract(
                    lines.stream()
                        .map(CustomerOrderItem::getLineTotal)
                        .reduce(BigDecimal.ZERO, BigDecimal::add))
            : line.getLineTotal();
    if (total(lineRefunds).add(request.amount()).compareTo(charged) > 0) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Refund exceeds remaining charge.");
    }

    if (request.returnedQuantity() > 0) {
      int alreadyReturned = lineRefunds.stream().mapToInt(Refund::returnedQuantity).sum();
      if (line == null
          || request.returnedQuantity() > line.getQuantity() - alreadyReturned
          || (!order.hasCheckoutReservation() && "NEW".equals(order.getOrderStatus()))) {
        throw new ResponseStatusException(HttpStatus.CONFLICT, "Return exceeds stock supplied.");
      }
      products
          .findForUpdate(line.getProductId(), businessId)
          .orElseThrow()
          .restoreStock(request.returnedQuantity());
    }
    var refund =
        jdbc.queryForObject(
            """
            insert into order_refund (id,business_id,order_id,order_item_id,amount,returned_quantity,reference,reason,recorded_by,request_key)
            values (?,?,?,?,?,?,?,?,?,?) returning *
            """,
            ROW,
            UUID.randomUUID(),
            businessId,
            orderId,
            request.orderItemId(),
            request.amount(),
            request.returnedQuantity(),
            reference,
            reason,
            actor,
            request.requestKey());
    order.recordRefund(request.amount());
    if (order.getRefundedAmount().compareTo(order.getTotalAmount()) == 0
        && Set.of("NEW", "ACCEPTED").contains(order.getOrderStatus())) {
      String previous = order.getOrderStatus();
      order.closeReservation("CANCELLED");
      events.save(new OrderStatusEvent(orderId, businessId, "ORDER", previous, "CANCELLED", actor));
    }
    return refund;
  }

  private BigDecimal total(List<Refund> refunds) {
    return refunds.stream().map(Refund::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
  }

  public record RefundRequest(
      @NotNull UUID requestKey,
      UUID orderItemId,
      @NotNull @PositiveOrZero @Digits(integer = 16, fraction = 2) BigDecimal amount,
      @PositiveOrZero int returnedQuantity,
      @NotBlank @Size(max = 120) String reference,
      @NotBlank @Size(max = 500) String reason) {}

  public record Refund(
      UUID id,
      UUID orderItemId,
      BigDecimal amount,
      int returnedQuantity,
      String reference,
      String reason,
      Instant recordedAt,
      UUID requestKey) {}
}
