package cm.kamerbiz.attention;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class AttentionController {
  private final AttentionService service;

  public AttentionController(AttentionService service) {
    this.service = service;
  }

  @GetMapping("/account/attention-preferences")
  public AttentionService.Preferences preferences(@AuthenticationPrincipal Jwt jwt) {
    return service.preferences(jwt);
  }

  public record PreferenceRequest(
      @NotNull Boolean paymentReminders,
      @NotNull Boolean weeklySummaries,
      @Min(0) int expectedRevision) {}

  @PutMapping("/account/attention-preferences")
  public AttentionService.Preferences update(
      @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody PreferenceRequest request) {
    return service.update(
        jwt, request.paymentReminders(), request.weeklySummaries(), request.expectedRevision());
  }

  @GetMapping("/businesses/{business}/weekly-summary")
  public AttentionService.Weekly weekly(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
          LocalDate week) {
    return service.weekly(jwt, business, week);
  }
}
