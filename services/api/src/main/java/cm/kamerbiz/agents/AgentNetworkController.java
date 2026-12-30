package cm.kamerbiz.agents;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class AgentNetworkController {
  private final AgentNetworkService agents;
  private final CommissionService ledger;

  public AgentNetworkController(AgentNetworkService agents, CommissionService ledger) {
    this.agents = agents;
    this.ledger = ledger;
  }

  @GetMapping("/agent/profile")
  public AgentNetworkService.Profile profile(@AuthenticationPrincipal Jwt jwt) {
    return agents.profile(jwt);
  }

  @PutMapping("/agent/profile")
  public AgentNetworkService.Profile enroll(
      @AuthenticationPrincipal Jwt jwt,
      @Valid @RequestBody AgentNetworkService.ProfileUpdate request) {
    return agents.enroll(jwt, request);
  }

  @GetMapping("/agent/offers")
  public List<AgentNetworkService.Offer> offers(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(defaultValue = "") @Size(max = 255) String q,
      @RequestParam(defaultValue = "") @Size(max = 120) String category,
      @RequestParam(defaultValue = "0") int page) {
    return agents.offers(jwt, q, category, page);
  }

  @GetMapping("/agent/offer-categories")
  public List<String> categories(@AuthenticationPrincipal Jwt jwt) {
    return agents.categories(jwt);
  }

  @PostMapping("/agent/links/{productId}")
  public AgentNetworkService.Link link(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID productId) {
    return agents.link(jwt, productId);
  }

  @GetMapping("/public/referrals/{token}")
  public ResponseEntity<Void> visit(
      @PathVariable String token, @CookieValue(value = "kb_ref", required = false) String cookie) {
    var visit = agents.visit(token, cookie);
    String destination = "/store/" + visit.storeSlug() + "/p/" + visit.productId();
    if (visit.agentStoreSlug() != null)
      destination +=
          "?agent="
              + java.net.URLEncoder.encode(
                  visit.agentStoreSlug(), java.nio.charset.StandardCharsets.UTF_8);
    return ResponseEntity.status(HttpStatus.SEE_OTHER)
        .location(URI.create(destination))
        .header(
            HttpHeaders.SET_COOKIE,
            ResponseCookie.from("kb_ref", visit.browserToken())
                .httpOnly(true)
                .secure(true)
                .sameSite("Lax")
                .path("/api/v1/public")
                .maxAge(Duration.ofDays(AgentNetworkService.ATTRIBUTION_DAYS))
                .build()
                .toString())
        .cacheControl(CacheControl.noStore())
        .header("Referrer-Policy", "no-referrer")
        .build();
  }

  @GetMapping("/businesses/{business}/products/{product}/promotion")
  public AgentNetworkService.Terms promotion(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID business, @PathVariable UUID product) {
    return agents.promotion(jwt, business, product);
  }

  @PutMapping("/businesses/{business}/products/{product}/promotion")
  public AgentNetworkService.Terms configure(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @PathVariable UUID product,
      @Valid @RequestBody AgentNetworkService.Terms terms) {
    return agents.configure(jwt, business, product, terms);
  }

  @GetMapping("/agent/metrics")
  public CommissionService.Metrics metrics(@AuthenticationPrincipal Jwt jwt) {
    return ledger.metrics(jwt);
  }

  @GetMapping("/agent/commissions")
  public List<CommissionService.Commission> agentClaims(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(required = false) UUID focus) {
    return ledger.agentCommissions(jwt, page, focus);
  }

  @GetMapping("/businesses/{business}/commissions")
  public List<CommissionService.Commission> vendorClaims(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(required = false) UUID agent,
      @RequestParam(required = false) UUID focus) {
    return ledger.vendorCommissions(jwt, business, page, agent, focus);
  }

  @GetMapping("/businesses/{business}/agent-balances")
  public List<CommissionService.AgentBalance> vendorBalances(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @RequestParam(defaultValue = "0") int page) {
    return ledger.vendorBalances(jwt, business, page);
  }

  @GetMapping("/businesses/{business}/agent-balances/{agent}/payable")
  public List<CommissionService.Commission> payableBatch(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID business, @PathVariable UUID agent) {
    return ledger.payableBatch(jwt, business, agent);
  }

  @GetMapping("/agent/payouts")
  public List<CommissionService.Payout> agentPayouts(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(required = false) UUID focus) {
    return ledger.agentPayouts(jwt, page, focus);
  }

  @GetMapping("/businesses/{business}/payouts")
  public List<CommissionService.Payout> vendorPayouts(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(required = false) UUID focus) {
    return ledger.vendorPayouts(jwt, business, page, focus);
  }

  @PostMapping("/businesses/{business}/payouts")
  public CommissionService.Payout record(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @Valid @RequestBody CommissionService.PayoutRequest request) {
    return ledger.recordPayout(jwt, business, request);
  }

  @GetMapping("/agent/performance")
  public List<CommissionService.PromotedProduct> agentPerformance(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "") @Size(max = 120) String q,
      @RequestParam(defaultValue = "") @Size(max = 120) String category,
      @RequestParam(defaultValue = "") @Size(max = 120) String vendor,
      @RequestParam(defaultValue = "ALL") String availability,
      @RequestParam(defaultValue = "orders") String sort) {
    return ledger.agentPerformance(jwt, page, q, category, vendor, availability, sort);
  }

  @GetMapping("/agent/promotion-filters")
  public CommissionService.PromotionFilters promotionFilters(@AuthenticationPrincipal Jwt jwt) {
    return ledger.promotionFilters(jwt);
  }

  @GetMapping("/agent/performance/{product}/traffic")
  public List<CommissionService.DailyTraffic> promotionTraffic(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID product) {
    return ledger.promotionTraffic(jwt, product);
  }

  @GetMapping("/businesses/{business}/agent-performance")
  public List<CommissionService.Performance> vendorPerformance(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @RequestParam(defaultValue = "0") int page) {
    return ledger.vendorPerformance(jwt, business, page);
  }

  @GetMapping("/agent/commissions/{id}/events")
  public List<CommissionService.Event> agentHistory(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestParam(defaultValue = "0") int page) {
    return ledger.agentHistory(jwt, id, page);
  }

  @GetMapping("/businesses/{business}/commissions/{id}/events")
  public List<CommissionService.Event> vendorHistory(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @PathVariable UUID id,
      @RequestParam(defaultValue = "0") int page) {
    return ledger.vendorHistory(jwt, business, id, page);
  }

  @PostMapping("/agent/commissions/{id}/disputes")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void dispute(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @Valid @RequestBody CommissionService.Reason request) {
    ledger.dispute(jwt, id, request.reason());
  }

  @PostMapping("/businesses/{business}/commissions/{id}/disputes")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void vendorDispute(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @PathVariable UUID id,
      @Valid @RequestBody CommissionService.Reason request) {
    ledger.vendorDispute(jwt, business, id, request.reason());
  }

  @GetMapping("/admin/commissions/{id}/events")
  public List<CommissionService.Event> adminHistory(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestParam(defaultValue = "0") int page) {
    return ledger.adminHistory(jwt, id, page);
  }

  @PutMapping("/admin/commissions/{id}/resolution")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void resolve(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @Valid @RequestBody CommissionService.Reason request) {
    ledger.resolve(jwt, id, request.reason());
  }
}
