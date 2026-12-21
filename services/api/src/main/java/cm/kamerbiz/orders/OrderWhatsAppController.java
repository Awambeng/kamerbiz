package cm.kamerbiz.orders;

import cm.kamerbiz.messaging.WhatsAppService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/public/orders/track/{token}/whatsapp")
public class OrderWhatsAppController {
  final JdbcTemplate db;
  final WhatsAppService service;

  public OrderWhatsAppController(JdbcTemplate db, WhatsAppService service) {
    this.db = db;
    this.service = service;
  }

  @GetMapping
  public boolean available(@PathVariable String token) {
    return service.ready()
        && Boolean.TRUE.equals(
            db.queryForObject(
                """
                select exists(select 1 from customer_order o join whatsapp_connection w on w.business_id=o.business_id
                  where o.tracking_token_hash=? and w.orders_enabled and crm_phone(o.phone) is not null)
                """,
                Boolean.class,
                TrackingTokenHash.hash(token)));
  }

  @PostMapping
  @Transactional
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void consent(@PathVariable String token) {
    if (!service.ready()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
    var orders =
        db.queryForList(
            """
            select o.id,o.business_id,crm_phone(o.phone) as phone from customer_order o join whatsapp_connection w on w.business_id=o.business_id
            where o.tracking_token_hash=? and w.orders_enabled and crm_phone(o.phone) is not null
            """,
            TrackingTokenHash.hash(token));
    if (orders.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    var order = orders.getFirst();
    db.update(
        "insert into whatsapp_order_consent(order_id) values(?) on conflict do nothing",
        order.get("id"));
    db.update(
        "insert into whatsapp_message(business_id,order_id,phone,kind,dedup_key) values(?,?,?,'ORDER',?) on conflict(dedup_key) do update set status='QUEUED',error_code=null,updated_at=now() where whatsapp_message.status='CANCELLED' and whatsapp_message.error_code in ('PAUSED','DISCONNECTED')",
        order.get("business_id"),
        order.get("id"),
        order.get("phone"),
        "order:" + order.get("id"));
  }
}
