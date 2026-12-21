package cm.kamerbiz.agents;

import java.util.UUID;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/agent/products/{product}")
public class AgentSharingController {
  private final AgentSharingService service;

  public AgentSharingController(AgentSharingService service) {
    this.service = service;
  }

  @GetMapping("/sharing")
  public ResponseEntity<AgentSharingService.Details> details(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID product,
      @RequestParam(defaultValue = "en") String language) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(service.material(jwt, product, language).details());
  }

  public record Kit(
      AgentSharingService.Details details, String imageBase64, boolean photoIncluded) {}

  @GetMapping("/sharing-kit")
  public ResponseEntity<Kit> kit(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID product,
      @RequestParam(defaultValue = "en") String language) {
    var material = service.material(jwt, product, language);
    var card = service.render(material);
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(
            new Kit(
                material.details(),
                java.util.Base64.getEncoder().encodeToString(card.bytes()),
                card.photoIncluded()));
  }

  @GetMapping(value = "/share-card", produces = MediaType.IMAGE_PNG_VALUE)
  public ResponseEntity<byte[]> card(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID product,
      @RequestParam(defaultValue = "en") String language) {
    var material = service.material(jwt, product, language);
    var card = service.render(material);
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .header("Content-Disposition", "attachment; filename=kamerbiz-product-" + product + ".png")
        .header("X-Kamerbiz-Photo", card.photoIncluded() ? "included" : "unavailable")
        .contentType(MediaType.IMAGE_PNG)
        .body(card.bytes());
  }
}
