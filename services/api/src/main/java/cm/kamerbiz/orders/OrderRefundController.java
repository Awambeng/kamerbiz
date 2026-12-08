package cm.kamerbiz.orders;

import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/businesses/{businessId}/orders/{orderId}/refunds")
public class OrderRefundController {
  private final OrderRefundService service;

  public OrderRefundController(OrderRefundService service) {
    this.service = service;
  }

  @GetMapping
  public List<OrderRefundService.Refund> history(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID businessId, @PathVariable UUID orderId) {
    return service.history(jwt, businessId, orderId);
  }

  @PostMapping
  public OrderRefundService.Refund record(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID businessId,
      @PathVariable UUID orderId,
      @Valid @RequestBody OrderRefundService.RefundRequest request) {
    return service.record(jwt, businessId, orderId, request);
  }
}
