package cm.kamerbiz.agents;

import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class CommissionResolutionController {
  private final CommissionResolutionService resolutions;

  public CommissionResolutionController(CommissionResolutionService resolutions) {
    this.resolutions = resolutions;
  }

  @GetMapping({
    "/agent/commissions/{id}/resolutions",
    "/businesses/{business}/commissions/{id}/resolutions"
  })
  public List<CommissionResolutionService.Resolution> list(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable(required = false) UUID business,
      @PathVariable UUID id) {
    return resolutions.list(jwt, business, id);
  }

  @PostMapping({
    "/agent/commissions/{id}/resolutions",
    "/businesses/{business}/commissions/{id}/resolutions"
  })
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void propose(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable(required = false) UUID business,
      @PathVariable UUID id,
      @Valid @RequestBody CommissionResolutionService.Proposal request) {
    resolutions.propose(jwt, business, id, request.reason());
  }

  @PutMapping({
    "/agent/commissions/{id}/resolutions/{proposal}",
    "/businesses/{business}/commissions/{id}/resolutions/{proposal}"
  })
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void respond(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable(required = false) UUID business,
      @PathVariable UUID id,
      @PathVariable UUID proposal,
      @Valid @RequestBody CommissionResolutionService.Decision request) {
    resolutions.respond(jwt, business, id, proposal, request);
  }
}
