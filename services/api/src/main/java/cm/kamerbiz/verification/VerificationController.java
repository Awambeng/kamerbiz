package cm.kamerbiz.verification;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
public class VerificationController {
  private final VerificationService service;
  private final JdbcTemplate db;

  public VerificationController(VerificationService service, JdbcTemplate db) {
    this.service = service;
    this.db = db;
  }

  @GetMapping("/businesses/{business}/verification")
  public VerificationService.State own(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID business) {
    return service.own(jwt, business);
  }

  @PostMapping(
      value = "/businesses/{business}/verification",
      consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public VerificationService.State submit(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @RequestParam String legalName,
      @RequestParam int expectedRevision,
      @RequestParam String noticeVersion,
      @RequestParam boolean consent,
      @RequestParam(defaultValue = "false") boolean fictional,
      @RequestPart MultipartFile front,
      @RequestPart MultipartFile back,
      @RequestPart MultipartFile proof) {
    return service.submit(
        jwt,
        business,
        legalName,
        expectedRevision,
        noticeVersion,
        consent,
        fictional,
        front,
        back,
        proof);
  }

  @GetMapping("/businesses/{business}/verification/documents/{kind}")
  public ResponseEntity<byte[]> ownDocument(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID business, @PathVariable String kind) {
    return service.document(jwt, business, kind, false);
  }

  @GetMapping("/businesses/{business}/verification/history")
  public List<Map<String, Object>> ownHistory(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @RequestParam(defaultValue = "0") int page) {
    return service.history(jwt, business, false, page);
  }

  @DeleteMapping("/businesses/{business}/verification")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void withdraw(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @RequestParam int expectedRevision) {
    service.withdraw(jwt, business, expectedRevision);
  }

  @GetMapping("/admin/verifications")
  public List<Map<String, Object>> queue(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(defaultValue = "PENDING") String status,
      @RequestParam(defaultValue = "0") int page) {
    return service.queue(jwt, status, page);
  }

  @GetMapping("/admin/verifications/{business}")
  public Map<String, Object> detail(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID business) {
    return service.detail(jwt, business);
  }

  public record Decision(
      @Min(0) int expectedRevision,
      @NotNull @Pattern(regexp = "VERIFIED|CHANGES_REQUESTED|REVOKED") String decision,
      @NotBlank @Size(max = 500) String reason,
      boolean identityChecked,
      boolean shopChecked) {}

  @PostMapping("/admin/verifications/{business}/decision")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void decide(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @Valid @RequestBody Decision decision) {
    service.decide(
        jwt,
        business,
        decision.expectedRevision(),
        decision.decision(),
        decision.reason(),
        decision.identityChecked(),
        decision.shopChecked());
  }

  @GetMapping("/admin/verifications/{business}/documents/{kind}")
  public ResponseEntity<byte[]> adminDocument(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID business, @PathVariable String kind) {
    return service.document(jwt, business, kind, true);
  }

  @GetMapping("/admin/verifications/{business}/history")
  public List<Map<String, Object>> adminHistory(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @RequestParam(defaultValue = "0") int page) {
    return service.history(jwt, business, true, page);
  }

  @GetMapping("/public/stores/{slug}/verification")
  public ResponseEntity<Map<String, Object>> badge(@PathVariable String slug) {
    UUID business =
        db.queryForList("select id from business_account where slug=?", UUID.class, slug).stream()
            .findFirst()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(Map.of("verified", service.verified(business), "scope", "OWNER_ID_AND_SHOP"));
  }
}
