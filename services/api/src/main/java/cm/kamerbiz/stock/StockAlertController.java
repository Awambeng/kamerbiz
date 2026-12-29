package cm.kamerbiz.stock;

import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/public")
public class StockAlertController {
  private final StockAlertService alerts;

  public StockAlertController(StockAlertService alerts) {
    this.alerts = alerts;
  }

  @GetMapping("/stores/{slug}/products/{product}")
  public ResponseEntity<StockAlertService.ProductInfo> product(
      @PathVariable String slug, @PathVariable UUID product) {
    return response(alerts.product(slug, product));
  }

  @PostMapping("/stores/{slug}/products/{product}/stock-alerts")
  public ResponseEntity<Void> subscribe(
      @PathVariable String slug,
      @PathVariable UUID product,
      @Valid @RequestBody StockAlertService.Subscribe input) {
    alerts.subscribe(slug, product, input);
    return ResponseEntity.status(HttpStatus.ACCEPTED).cacheControl(CacheControl.noStore()).build();
  }

  @GetMapping("/stock-alerts/{token}")
  public ResponseEntity<StockAlertService.AlertView> view(@PathVariable String token) {
    return response(alerts.view(token));
  }

  @PostMapping("/stock-alerts/{token}/confirm")
  public ResponseEntity<StockAlertService.AlertView> confirm(@PathVariable String token) {
    return response(alerts.confirm(token));
  }

  @PostMapping("/stock-alerts/{token}/unsubscribe")
  public ResponseEntity<StockAlertService.AlertView> unsubscribe(@PathVariable String token) {
    return response(alerts.unsubscribe(token));
  }

  private static <T> ResponseEntity<T> response(T value) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .header("Referrer-Policy", "no-referrer")
        .body(value);
  }
}
