package cm.kamerbiz.messaging;

import cm.kamerbiz.business.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
public class WhatsAppController {
  final JdbcTemplate db;
  final BusinessMembershipAuthorizationService auth;
  final WhatsAppService service;
  final WhatsAppGateway gateway;

  public WhatsAppController(
      JdbcTemplate db,
      BusinessMembershipAuthorizationService auth,
      WhatsAppService service,
      WhatsAppGateway gateway) {
    this.db = db;
    this.auth = auth;
    this.service = service;
    this.gateway = gateway;
  }

  void owner(Jwt jwt, UUID business) {
    auth.requireMembership(jwt, business, Set.of(BusinessRole.OWNER));
  }

  public record Connection(
      @NotBlank @Pattern(regexp = "[0-9]{5,40}") String phoneId,
      @NotBlank @Pattern(regexp = "[0-9]{5,40}") String accountId,
      @NotBlank @Size(max = 4096) String token,
      @NotBlank @Pattern(regexp = "[a-z0-9_]{1,100}") String orderTemplate,
      @NotBlank @Pattern(regexp = "[a-z0-9_]{1,100}") String followTemplate,
      @NotBlank @Pattern(regexp = "[a-z]{2}(_[A-Z]{2})?") String language) {}

  @GetMapping("/businesses/{business}/whatsapp")
  public Map<String, Object> settings(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID business) {
    owner(jwt, business);
    var rows =
        db.queryForList(
            "select display_phone,orders_enabled,follow_enabled,order_template,follow_template,language,order_preview,follow_preview from whatsapp_connection where business_id=?",
            business);
    var result = new LinkedHashMap<String, Object>();
    result.put("available", service.enabled && gateway.configured());
    result.put("connection", rows.isEmpty() ? null : rows.getFirst());
    return result;
  }

  @PutMapping("/businesses/{business}/whatsapp")
  @Transactional
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void connect(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @Valid @RequestBody Connection value) {
    owner(jwt, business);
    if (!service.enabled || !gateway.configured())
      throw new ResponseStatusException(
          HttpStatus.SERVICE_UNAVAILABLE, "WhatsApp setup is required.");
    service.lock(business);
    try {
      var checked =
          gateway.verify(
              value.phoneId,
              value.accountId,
              value.token,
              value.orderTemplate,
              value.followTemplate,
              value.language);
      db.update(
          """
          insert into whatsapp_connection(business_id,phone_id,account_id,token_cipher,display_phone,order_template,follow_template,language,order_preview,follow_preview)
          values(?,?,?,?,?,?,?,?,?,?) on conflict(business_id) do update set phone_id=excluded.phone_id,account_id=excluded.account_id,token_cipher=excluded.token_cipher,
          display_phone=excluded.display_phone,order_template=excluded.order_template,follow_template=excluded.follow_template,language=excluded.language,order_preview=excluded.order_preview,follow_preview=excluded.follow_preview,
          orders_enabled=false,follow_enabled=false,connected_at=now()
          """,
          business,
          value.phoneId,
          value.accountId,
          gateway.encrypt(value.token),
          checked.number(),
          value.orderTemplate,
          value.followTemplate,
          value.language,
          checked.orderPreview(),
          checked.followPreview());
    } catch (org.springframework.dao.DuplicateKeyException e) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Phone already connected.");
    } catch (Exception e) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Verify the business account, token and approved templates.");
    }
  }

  public record Automation(boolean orders, boolean followUps) {}

  @PatchMapping("/businesses/{business}/whatsapp")
  @Transactional
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void automation(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @RequestBody Automation value) {
    owner(jwt, business);
    service.lock(business);
    if (!service.enabled || !gateway.configured())
      throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
    if (db.update(
            "update whatsapp_connection set orders_enabled=?,follow_enabled=? where business_id=?",
            value.orders,
            value.followUps,
            business)
        != 1) throw new ResponseStatusException(HttpStatus.CONFLICT);
    db.update(
        "update whatsapp_message set status='CANCELLED',error_code='PAUSED',updated_at=now() where business_id=? and status='QUEUED' and ((kind='ORDER' and not ?) or (kind='FOLLOW_UP' and not ?))",
        business,
        value.orders,
        value.followUps);
  }

  @DeleteMapping("/businesses/{business}/whatsapp")
  @Transactional
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void disconnect(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID business) {
    owner(jwt, business);
    service.lock(business);
    db.update("delete from whatsapp_connection where business_id=?", business);
    db.update(
        "update whatsapp_message set status='CANCELLED',error_code='DISCONNECTED',updated_at=now() where business_id=? and status='QUEUED'",
        business);
  }

  @GetMapping("/businesses/{business}/whatsapp/messages")
  public Map<String, Object> history(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID business,
      @RequestParam(defaultValue = "0") int page) {
    owner(jwt, business);
    if (page < 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    var rows =
        db.queryForList(
            """
            select m.id,m.kind,m.phone,m.status,m.error_code,m.created_at,o.reference from whatsapp_message m left join customer_order o on o.id=m.order_id
            where m.business_id=? order by m.created_at desc,m.id limit 26 offset ?
            """,
            business,
            (long) page * 25);
    return Map.of(
        "entries", rows.subList(0, Math.min(25, rows.size())), "hasNext", rows.size() > 25);
  }

  @PostMapping("/businesses/{business}/whatsapp/messages/{id}/retry")
  @Transactional
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void retry(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID business, @PathVariable UUID id) {
    owner(jwt, business);
    service.lock(business);
    if (db.update(
            "update whatsapp_message set status='QUEUED',error_code=null,updated_at=now() where business_id=? and id=? and status='FAILED' and provider_id is null",
            business,
            id)
        != 1) throw new ResponseStatusException(HttpStatus.CONFLICT);
  }
}
