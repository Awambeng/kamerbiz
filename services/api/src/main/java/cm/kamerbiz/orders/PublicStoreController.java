package cm.kamerbiz.orders;

import cm.kamerbiz.orders.OrderService.CreateOrderRequest;
import cm.kamerbiz.orders.OrderService.OrderCreated;
import cm.kamerbiz.orders.OrderService.StoreResponse;
import cm.kamerbiz.orders.OrderService.TrackingResponse;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/public")
public class PublicStoreController {
  private final OrderService service;

  public PublicStoreController(OrderService service) {
    this.service = service;
  }

  @GetMapping("/stores/{slug}")
  public StoreResponse store(@PathVariable String slug) {
    return service.store(slug);
  }

  @PostMapping("/stores/{slug}/orders")
  @ResponseStatus(HttpStatus.CREATED)
  public OrderCreated order(
      @PathVariable String slug,
      @Valid @RequestBody CreateOrderRequest request,
      @CookieValue(name = "kb_ref", required = false) String browserToken) {
    return service.create(slug, request, browserToken);
  }

  @GetMapping("/orders/status/{key}")
  public TrackingResponse status(@PathVariable UUID key) {
    return service.sharedStatus(key);
  }

  @GetMapping("/orders/track/{token}")
  public TrackingResponse track(@PathVariable String token) {
    return service.track(token);
  }

  @GetMapping("/orders/track/{token}/receipt")
  public org.springframework.http.ResponseEntity<OrderService.ReceiptResponse> receipt(
      @PathVariable String token) {
    return org.springframework.http.ResponseEntity.ok()
        .cacheControl(org.springframework.http.CacheControl.noStore())
        .body(service.receipt(token));
  }

  @PostMapping("/orders/track/{token}/cancel")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void cancel(@PathVariable String token) {
    service.cancelReservation(token);
  }
}
