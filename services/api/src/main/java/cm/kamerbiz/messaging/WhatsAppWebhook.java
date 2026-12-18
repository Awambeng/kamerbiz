package cm.kamerbiz.messaging;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/api/v1/public/whatsapp/webhook")
public class WhatsAppWebhook {
  final WhatsAppGateway gateway;
  final JdbcTemplate db;
  final WhatsAppService service;
  final ObjectMapper mapper = new ObjectMapper();

  public WhatsAppWebhook(WhatsAppGateway gateway, JdbcTemplate db, WhatsAppService service) {
    this.gateway = gateway;
    this.db = db;
    this.service = service;
  }

  @GetMapping(produces = "text/plain")
  public String verify(
      @RequestParam("hub.mode") String mode,
      @RequestParam("hub.verify_token") String token,
      @RequestParam("hub.challenge") String challenge) {
    if (!gateway.configured()
        || !"subscribe".equals(mode)
        || !MessageDigest.isEqual(
            token.getBytes(StandardCharsets.UTF_8),
            gateway.verifyToken().getBytes(StandardCharsets.UTF_8)))
      throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    return challenge;
  }

  @PostMapping
  @Transactional
  public void receive(
      @RequestBody byte[] body,
      @RequestHeader(value = "X-Hub-Signature-256", defaultValue = "") String signature) {
    if (body.length > 1_000_000 || !valid(body, signature))
      throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    JsonNode payload;
    try {
      payload = mapper.readTree(body);
    } catch (Exception e) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }
    for (var entry : payload.path("entry"))
      for (var change : entry.path("changes")) {
        var value = change.path("value");
        String phoneId = value.path("metadata").path("phone_number_id").asText();
        var shops =
            db.queryForList(
                "select business_id from whatsapp_connection where phone_id=?", phoneId);
        if (shops.isEmpty()) continue;
        UUID business = (UUID) shops.getFirst().get("business_id");
        service.lock(business);
        for (var event : value.path("statuses")) {
          String provider = event.path("id").asText(),
              state = event.path("status").asText().toUpperCase(Locale.ROOT);
          if (!Set.of("SENT", "DELIVERED", "READ", "FAILED").contains(state) || provider.isBlank())
            continue;
          String callback = event.path("biz_opaque_callback_data").asText();
          UUID correlation = null;
          try {
            correlation = UUID.fromString(callback);
          } catch (IllegalArgumentException ignored) {
          }
          // A signed callback can reconcile an interrupted provider response.
          db.update(
              """
              update whatsapp_message set provider_id=coalesce(provider_id,?),status=?,updated_at=now(),
                error_code=case when ?='FAILED' then 'PROVIDER_DELIVERY_FAILED' else null end
              where business_id=? and (provider_id=? or (id=? and provider_id is null and status in ('SENDING','UNKNOWN')))
              and status not in ('CANCELLED','READ') and not (status='DELIVERED' and ? in ('SENT','FAILED'))
              and not (status='FAILED' and ?='SENT')
              """,
              provider,
              state,
              state,
              business,
              provider,
              correlation,
              state,
              state);
          if (state.equals("DELIVERED") || state.equals("READ")) {
            db.update(
                """
                insert into customer_follow_up(business_id,customer_id,phone,actor_id,action)
                select m.business_id,m.customer_id,m.phone,
                 (select user_id from business_membership where business_id=m.business_id and role='OWNER' order by created_at,id limit 1),'CONTACTED'
                from whatsapp_message m where m.business_id=? and m.provider_id=? and m.kind='FOLLOW_UP' and not m.contact_recorded
                """,
                business,
                provider);
            db.update(
                "update whatsapp_message set contact_recorded=true where business_id=? and provider_id=?",
                business,
                provider);
          }
        }
        for (var event : value.path("messages")) {
          String text = event.path("text").path("body").asText().trim().toUpperCase(Locale.ROOT);
          if (!Set.of("STOP", "UNSUBSCRIBE", "ARRET", "ARRÊT").contains(text)) continue;
          String recipient = event.path("from").asText();
          if (!recipient.matches("[1-9][0-9]{7,14}")) continue;
          String id = event.path("id").asText();
          if (id.isBlank()) continue;
          if (db.update(
                  "insert into whatsapp_inbound_event(provider_id) values(?) on conflict do nothing",
                  id)
              == 0) continue;
          db.update(
              """
              insert into customer_contact_preference(business_id,phone,customer_id,allowed,source,actor_id)
              select ?,?,coalesce((select customer_id from crm_customer where business_id=? and phone=? limit 1),gen_random_uuid()),false,'WhatsApp STOP',
                (select user_id from business_membership where business_id=? and role='OWNER' order by created_at,id limit 1)
              on conflict(business_id,phone) do update set allowed=false,source='WhatsApp STOP',recorded_at=now()
              """,
              business,
              recipient,
              business,
              recipient,
              business);
          db.update(
              "update whatsapp_message set status='CANCELLED',error_code='OPTED_OUT',updated_at=now() where business_id=? and phone=? and status='QUEUED' and kind='FOLLOW_UP'",
              business,
              recipient);
        }
      }
  }

  boolean valid(byte[] body, String signature) {
    if (!gateway.configured() || !signature.matches("sha256=[a-fA-F0-9]{64}")) return false;
    try {
      var mac = Mac.getInstance("HmacSHA256");
      mac.init(
          new SecretKeySpec(gateway.appSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
      return MessageDigest.isEqual(
          mac.doFinal(body), HexFormat.of().parseHex(signature.substring(7)));
    } catch (Exception e) {
      return false;
    }
  }
}
