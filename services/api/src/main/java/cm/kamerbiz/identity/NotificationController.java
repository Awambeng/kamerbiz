package cm.kamerbiz.identity;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/account/notifications")
public class NotificationController {
  private final JdbcTemplate db;
  private final IdentityService identities;

  public NotificationController(JdbcTemplate db, IdentityService identities) {
    this.db = db;
    this.identities = identities;
  }

  @GetMapping
  public List<Map<String, Object>> list(
      @AuthenticationPrincipal Jwt jwt, @RequestParam(defaultValue = "0") int page) {
    return db.queryForList(
        """
        select id,kind,reference,created_at as "createdAt",read_at as "readAt"
        from account_notification where user_id=? order by created_at desc,id limit 50 offset ?
        """,
        identities.synchronize(jwt).getId(),
        AdministrationService.offset(page));
  }

  public record Unread(long count) {}

  @GetMapping("/unread")
  public Unread unread(@AuthenticationPrincipal Jwt jwt) {
    return new Unread(
        db.queryForObject(
            "select count(*) from account_notification where user_id=? and read_at is null",
            Long.class,
            identities.synchronize(jwt).getId()));
  }

  @PostMapping("/read-all")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void readAll(@AuthenticationPrincipal Jwt jwt) {
    db.update(
        "update account_notification set read_at=now() where user_id=? and read_at is null",
        identities.synchronize(jwt).getId());
  }

  @PostMapping("/{id}/read")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void read(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    if (db.update(
            "update account_notification set read_at=coalesce(read_at,now()) where id=? and user_id=?",
            id,
            identities.synchronize(jwt).getId())
        == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
  }
}
