package cm.kamerbiz.business;

import cm.kamerbiz.identity.IdentityService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
public class TeamController {
  private final JdbcTemplate db;
  private final BusinessMembershipAuthorizationService auth;
  private final IdentityService identity;
  private final ApplicationEventPublisher events;
  private final boolean emailEnabled;

  public TeamController(
      JdbcTemplate db,
      BusinessMembershipAuthorizationService auth,
      IdentityService identity,
      ApplicationEventPublisher events,
      @org.springframework.beans.factory.annotation.Value(
              "${app.notifications.email-enabled:false}")
          boolean emailEnabled) {
    this.db = db;
    this.auth = auth;
    this.identity = identity;
    this.events = events;
    this.emailEnabled = emailEnabled;
  }

  public record Access(@NotNull BusinessRole role, boolean refundGrant, boolean exportGrant) {
    void validate() {
      if (role == BusinessRole.OWNER
          || role != BusinessRole.MANAGER && (refundGrant || exportGrant))
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid team permissions.");
    }
  }

  public record Invite(
      @NotBlank @Email @Size(max = 320) String email, @NotNull @Valid Access access) {}

  public record InviteLink(String path) {}

  public record InviteMail(UUID id, String email, String path) {}

  public record Token(@NotBlank @Size(max = 80) String token) {}

  public record Member(
      UUID id, String email, String name, String role, boolean refundGrant, boolean exportGrant) {}

  public record Pending(
      UUID id,
      String email,
      String role,
      java.time.Instant expiresAt,
      boolean refundGrant,
      boolean exportGrant,
      String emailStatus) {}

  public record Team(List<Member> members, List<Pending> pending) {}

  private UUID owner(Jwt jwt, UUID business) {
    return auth.requireMembership(jwt, business, Set.of(BusinessRole.OWNER)).getUser().getId();
  }

  private void lock(UUID business) {
    db.queryForObject(
        "select id from business_account where id=? for update", UUID.class, business);
  }

  private void log(UUID business, UUID actor, String action, UUID target) {
    db.update(
        "insert into team_access_event(business_id,actor_id,action,target_id) values(?,?,?,?)",
        business,
        actor,
        action,
        target);
  }

  private static String hash(String token) {
    try {
      return HexFormat.of()
          .formatHex(
              MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
    } catch (java.security.NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }

  private static ResponseStatusException unavailable() {
    return new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation or member unavailable.");
  }

  @GetMapping("/businesses/{business}/team")
  @Transactional(readOnly = true)
  public Team team(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID business) {
    owner(jwt, business);
    var members =
        db.query(
            """
            select m.id,u.email,u.display_name,m.role,m.refund_grant,m.export_grant from business_membership m join user_account u on u.id=m.user_id
            where m.business_id=? order by m.created_at,m.id
            """,
            (r, i) ->
                new Member(
                    r.getObject(1, UUID.class),
                    r.getString(2),
                    r.getString(3),
                    r.getString(4),
                    r.getBoolean(5),
                    r.getBoolean(6)),
            business);
    var pending =
        db.query(
            "select id,email,role,expires_at,refund_grant,export_grant,email_status from team_invitation where business_id=? and closed_at is null and expires_at>now() order by expires_at,id",
            (r, i) ->
                new Pending(
                    r.getObject(1, UUID.class),
                    r.getString(2),
                    r.getString(3),
                    r.getTimestamp(4).toInstant(),
                    r.getBoolean(5),
                    r.getBoolean(6),
                    r.getString(7)),
            business);
    return new Team(members, pending);
  }

  @PostMapping("/businesses/{business}/team/invitations")
  @Transactional
  public InviteLink invite(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @Valid @RequestBody Invite request) {
    UUID actor = owner(jwt, business);
    request.access.validate();
    lock(business);
    String email = request.email.trim().toLowerCase(Locale.ROOT);
    if (Boolean.TRUE.equals(
        db.queryForObject(
            "select exists(select 1 from business_membership m join user_account u on u.id=m.user_id where m.business_id=? and lower(u.email)=?)",
            Boolean.class,
            business,
            email)))
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Already a team member.");
    db.update(
        "update team_invitation set closed_at=now() where business_id=? and email=? and closed_at is null",
        business,
        email);
    String token = UUID.randomUUID().toString() + UUID.randomUUID();
    UUID id =
        db.queryForObject(
            "insert into team_invitation(business_id,email,role,refund_grant,export_grant,token_hash) values(?,?,?,?,?,?) returning id",
            UUID.class,
            business,
            email,
            request.access.role.name(),
            request.access.refundGrant,
            request.access.exportGrant,
            hash(token));
    log(business, actor, "INVITED", id);
    String path = "/join-team#" + token;
    if (emailEnabled) db.update("update team_invitation set email_status='PENDING' where id=?", id);
    events.publishEvent(new InviteMail(id, email, path));
    return new InviteLink(path);
  }

  @DeleteMapping("/businesses/{business}/team/invitations/{id}")
  @Transactional
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void revoke(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID business, @PathVariable UUID id) {
    UUID actor = owner(jwt, business);
    lock(business);
    if (db.update(
            "update team_invitation set closed_at=now() where business_id=? and id=? and closed_at is null",
            business,
            id)
        != 1) throw unavailable();
    log(business, actor, "REVOKED", id);
  }

  @PostMapping("/team/accept")
  @Transactional
  public UUID accept(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Token request) {
    var user = identity.synchronize(jwt);
    identity.lockWorkspace(user.getId());
    String email = jwt.getClaimAsString("email");
    if (identity.isAgent(user))
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "AGENT_ACCOUNT");
    if (!Boolean.TRUE.equals(jwt.getClaim("email_verified")) || email == null)
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "VERIFIED_EMAIL_REQUIRED");
    String digest = hash(request.token);
    var business =
        db
            .query(
                "select business_id from team_invitation where token_hash=?",
                (r, i) -> r.getObject(1, UUID.class),
                digest)
            .stream()
            .findFirst()
            .orElseThrow(TeamController::unavailable);
    lock(business);
    var invitation =
        db
            .query(
                "select id,role,refund_grant,export_grant from team_invitation where token_hash=? and email=? and closed_at is null and expires_at>now()",
                (r, i) ->
                    new Member(
                        r.getObject(1, UUID.class),
                        null,
                        null,
                        r.getString(2),
                        r.getBoolean(3),
                        r.getBoolean(4)),
                digest,
                email.trim().toLowerCase(Locale.ROOT))
            .stream()
            .findFirst()
            .orElseThrow(TeamController::unavailable);
    if (db.update(
            "insert into business_membership(id,business_id,user_id,role,refund_grant,export_grant) values(gen_random_uuid(),?,?,?,?,?) on conflict(business_id,user_id) do nothing",
            business,
            user.getId(),
            invitation.role,
            invitation.refundGrant,
            invitation.exportGrant)
        != 1) throw new ResponseStatusException(HttpStatus.CONFLICT, "Already a member.");
    db.update("update team_invitation set closed_at=now() where id=?", invitation.id);
    log(business, user.getId(), "ACCEPTED", invitation.id);
    return business;
  }

  @PatchMapping("/businesses/{business}/team/members/{id}")
  @Transactional
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void update(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @PathVariable UUID id,
      @Valid @RequestBody Access access) {
    UUID actor = owner(jwt, business);
    access.validate();
    lock(business);
    if (db.update(
            "update business_membership set role=?,refund_grant=?,export_grant=? where business_id=? and id=? and role<>'OWNER'",
            access.role.name(),
            access.refundGrant,
            access.exportGrant,
            business,
            id)
        != 1) throw unavailable();
    log(business, actor, "CHANGED", id);
  }

  @DeleteMapping("/businesses/{business}/team/members/{id}")
  @Transactional
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void remove(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID business, @PathVariable UUID id) {
    UUID actor = owner(jwt, business);
    lock(business);
    if (db.update(
            "delete from business_membership where business_id=? and id=? and role<>'OWNER'",
            business,
            id)
        != 1) throw unavailable();
    log(business, actor, "REMOVED", id);
  }
}
