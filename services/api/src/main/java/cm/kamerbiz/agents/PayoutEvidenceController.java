package cm.kamerbiz.agents;

import cm.kamerbiz.business.BusinessMembershipAuthorizationService;
import cm.kamerbiz.catalog.ProductImageValidator;
import java.io.IOException;
import java.util.Arrays;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
public class PayoutEvidenceController {
  private final JdbcClient db;
  private final AgentNetworkService agents;
  private final BusinessMembershipAuthorizationService memberships;

  public PayoutEvidenceController(
      JdbcClient db,
      AgentNetworkService agents,
      BusinessMembershipAuthorizationService memberships) {
    this.db = db;
    this.agents = agents;
    this.memberships = memberships;
  }

  private void vendor(Jwt jwt, UUID business, UUID payout) {
    memberships.requireMembership(jwt, business, AgentNetworkService.COMMISSION_OWNERS);
    if (!db.sql("SELECT EXISTS(SELECT 1 FROM agent_payout WHERE id=? AND business_id=?)")
        .params(payout, business)
        .query(Boolean.class)
        .single()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
  }

  @PostMapping(
      value = "/businesses/{business}/payouts/{payout}/evidence",
      consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  @Transactional
  public ResponseEntity<Void> upload(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @PathVariable UUID payout,
      @RequestPart MultipartFile evidence)
      throws IOException {
    vendor(jwt, business, payout);
    String type = evidence.getContentType();
    if (type == null
        || !Set.of("image/jpeg", "image/png", "image/webp").contains(type)
        || evidence.isEmpty()
        || evidence.getSize() > 2097152)
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Upload a JPEG, PNG or WebP up to 2 MB.");
    byte[] bytes = evidence.getBytes();
    try {
      new ProductImageValidator().validate(bytes, type);
    } catch (IllegalArgumentException error) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid image.");
    }
    db.sql(
            "INSERT INTO agent_payout_evidence(payout_id,content_type,contents) VALUES(?,?,?) ON CONFLICT DO NOTHING")
        .params(payout, type, bytes)
        .update();
    byte[] saved =
        db.sql("SELECT contents FROM agent_payout_evidence WHERE payout_id=?")
            .param(payout)
            .query(byte[].class)
            .single();
    if (!Arrays.equals(saved, bytes))
      throw new ResponseStatusException(HttpStatus.CONFLICT, "A proof has already been attached.");
    return ResponseEntity.noContent().build();
  }

  @GetMapping("/businesses/{business}/payouts/{payout}/evidence")
  public ResponseEntity<byte[]> vendorEvidence(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID business, @PathVariable UUID payout) {
    vendor(jwt, business, payout);
    return image(payout);
  }

  @GetMapping("/agent/payouts/{payout}/evidence")
  public ResponseEntity<byte[]> agentEvidence(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID payout) {
    UUID agent = agents.agentId(jwt);
    if (!db.sql("SELECT EXISTS(SELECT 1 FROM agent_payout WHERE id=? AND agent_id=?)")
        .params(payout, agent)
        .query(Boolean.class)
        .single()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    return image(payout);
  }

  private ResponseEntity<byte[]> image(UUID payout) {
    return db.sql("SELECT content_type,contents FROM agent_payout_evidence WHERE payout_id=?")
        .param(payout)
        .query((row, i) ->
            ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .header("X-Content-Type-Options", "nosniff")
                .contentType(MediaType.parseMediaType(row.getString(1)))
                .body(row.getBytes(2)))
        .optional()
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }
}
