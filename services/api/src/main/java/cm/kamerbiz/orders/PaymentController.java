package cm.kamerbiz.orders;

import cm.kamerbiz.orders.PaymentService.Evidence;
import cm.kamerbiz.orders.PaymentService.PaymentMethodView;
import cm.kamerbiz.orders.PaymentService.PaymentSubmissionView;
import cm.kamerbiz.orders.PaymentService.PaymentTrackingView;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
public class PaymentController {
  private final PaymentService service;

  public PaymentController(PaymentService service) {
    this.service = service;
  }

  @GetMapping("/api/v1/public/stores/{slug}/payment-methods")
  public List<PaymentMethodView> publicMethods(@PathVariable String slug) {
    return service.publicMethods(slug);
  }

  @PostMapping(
      value = "/api/v1/public/orders/track/{token}/payments",
      consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public PaymentSubmissionView submit(
      @PathVariable String token,
      @RequestParam UUID paymentMethodId,
      @RequestParam(required = false) String transactionReference,
      @RequestPart(required = false) MultipartFile evidence) {
    if (evidence == null || evidence.isEmpty()) {
      throw new org.springframework.web.server.ResponseStatusException(
          org.springframework.http.HttpStatus.BAD_REQUEST, "Upload a payment screenshot.");
    }
    return service.submit(token, paymentMethodId, transactionReference, evidence);
  }

  @GetMapping("/api/v1/public/orders/track/{token}/payment-methods")
  public List<PaymentMethodView> methodsForOrder(@PathVariable String token) {
    return service.methodsForOrder(token);
  }

  @GetMapping("/api/v1/public/orders/track/{token}/payment")
  public PaymentTrackingView tracking(@PathVariable String token) {
    return service.track(token);
  }

  @GetMapping("/api/v1/businesses/{businessId}/payment-methods")
  public List<PaymentMethodView> methods(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID businessId) {
    return service.vendorMethods(jwt, businessId);
  }

  @PutMapping("/api/v1/businesses/{businessId}/payment-methods")
  public PaymentMethodView saveMethod(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID businessId,
      @RequestBody PaymentMethodRequest request) {
    return service.saveMethod(
        jwt,
        businessId,
        request.type(),
        request.recipientName(),
        request.paymentNumber(),
        request.enabled(),
        request.withdrawalFee());
  }

  @GetMapping("/api/v1/businesses/{businessId}/payments")
  public List<PaymentSubmissionView> payments(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID businessId) {
    return service.list(jwt, businessId);
  }

  @GetMapping("/api/v1/businesses/{businessId}/payments/page")
  public VendorPage<PaymentSubmissionView> page(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID businessId,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(required = false) UUID focus,
      @RequestParam(defaultValue = "") String search,
      @RequestParam(defaultValue = "") String status) {
    return service.page(jwt, businessId, page, focus, search, status);
  }

  @PostMapping("/api/v1/businesses/{businessId}/payments/{submissionId}/review")
  public PaymentSubmissionView review(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID businessId,
      @PathVariable UUID submissionId,
      @RequestBody PaymentReviewRequest request) {
    return service.review(jwt, businessId, submissionId, request.decision(), request.reason());
  }

  @GetMapping("/api/v1/businesses/{businessId}/payments/{submissionId}/evidence")
  public ResponseEntity<byte[]> evidence(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID businessId,
      @PathVariable UUID submissionId) {
    Evidence evidence = service.evidence(jwt, businessId, submissionId);
    return ResponseEntity.ok()
        .header(HttpHeaders.CACHE_CONTROL, "no-store")
        .contentType(MediaType.parseMediaType(evidence.contentType()))
        .body(evidence.bytes());
  }

  public record PaymentMethodRequest(
      String type,
      String recipientName,
      String paymentNumber,
      boolean enabled,
      java.math.BigDecimal withdrawalFee) {}

  public record PaymentReviewRequest(String decision, String reason) {}
}
