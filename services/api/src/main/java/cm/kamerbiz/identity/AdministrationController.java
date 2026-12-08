package cm.kamerbiz.identity;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class AdministrationController {
  private final AdministrationService service;

  public AdministrationController(AdministrationService service) {
    this.service = service;
  }

  @GetMapping("/admin/summary")
  public Map<String, Object> summary(@AuthenticationPrincipal Jwt jwt) {
    return service.summary(jwt);
  }

  @GetMapping("/admin/{collection:users|businesses|products|orders|agents|commissions|audit}")
  public List<Map<String, Object>> list(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable String collection,
      @RequestParam(defaultValue = "0") int page) {
    return service.list(
        jwt, AdministrationService.Collection.valueOf(collection.toUpperCase(Locale.ROOT)), page);
  }

  public record StatusRequest(
      @NotNull @Pattern(regexp = "ACTIVE|SUSPENDED") String status,
      @NotBlank @Size(max = 500) String reason) {}

  public record ModerationRequest(
      @NotNull Boolean moderated, @NotBlank @Size(max = 500) String reason) {}

  @PatchMapping("/admin/users/{id}/status")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void status(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @Valid @RequestBody StatusRequest request) {
    service.status(jwt, id, request.status(), request.reason());
  }

  @PatchMapping("/admin/products/{id}/moderation")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void moderate(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @Valid @RequestBody ModerationRequest request) {
    service.moderate(jwt, id, request.moderated(), request.reason());
  }

  @PostMapping("/account/deletion-request")
  @ResponseStatus(HttpStatus.ACCEPTED)
  public void requestDeletion(@AuthenticationPrincipal Jwt jwt) {
    service.requestDeletion(jwt);
  }
}
