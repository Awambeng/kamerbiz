package cm.kamerbiz.messaging;

import cm.kamerbiz.business.*;
import java.math.BigDecimal;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class WhatsAppService {
  final JdbcTemplate db;
  final WhatsAppGateway gateway;
  final TransactionTemplate tx;
  final String origin;
  final boolean enabled;

  public WhatsAppService(
      JdbcTemplate db,
      WhatsAppGateway gateway,
      PlatformTransactionManager transactions,
      @Value("${app.security.allowed-origin}") String origin,
      @Value("${app.whatsapp.enabled:false}") boolean enabled) {
    this.db = db;
    this.gateway = gateway;
    this.tx = new TransactionTemplate(transactions);
    this.origin = origin;
    this.enabled = enabled;
  }

  public boolean ready() {
    return enabled && gateway.configured();
  }

  void lock(UUID business) {
    db.queryForObject(
        "select id from business_account where id=? for update", UUID.class, business);
  }

  @Scheduled(fixedDelayString = "${app.whatsapp.poll-delay:15000}")
  public void tick() {
    if (!enabled || !gateway.configured()) return;
    tx.executeWithoutResult(status -> {
      db.update(
          "update whatsapp_message set status='UNKNOWN',error_code='DELIVERY_UNCONFIRMED',updated_at=now() where status='SENDING' and updated_at<now()-interval '5 minutes'");
      db.update(
          """
          insert into whatsapp_message(business_id,customer_id,phone,kind,dedup_key)
          select c.business_id,c.customer_id,c.phone,'FOLLOW_UP',
            'follow:'||c.business_id||':'||c.phone||':'||greatest(c.last_purchase,coalesce(c.last_action,c.last_purchase))::text
          from crm_customer c join whatsapp_connection w on w.business_id=c.business_id
          where c.due and w.follow_enabled
          and extract(hour from now() at time zone 'Africa/Douala') between 9 and 17
          and not exists(select 1 from whatsapp_message m where m.business_id=c.business_id and m.phone=c.phone
            and (m.status in ('QUEUED','SENDING','UNKNOWN') or (m.status in ('SENT','DELIVERED','READ','FAILED') and m.created_at>now()-make_interval(days=>c.follow_up_days))))
          limit 100 on conflict(dedup_key) do update set status='QUEUED',error_code=null,created_at=now(),updated_at=now()
          where whatsapp_message.status='CANCELLED'
          """);
    });
    var job =
        tx.execute(status -> {
          var jobs =
              db.queryForList(
                  "select * from whatsapp_message where status='QUEUED' and (kind='ORDER' or extract(hour from now() at time zone 'Africa/Douala') between 9 and 17) order by created_at,id limit 1 for update skip locked");
          if (jobs.isEmpty()) return null;
          var row = jobs.getFirst();
          db.update(
              "update whatsapp_message set status='SENDING',updated_at=now() where id=?",
              row.get("id"));
          return row;
        });
    if (job == null) return;
    dispatch(job);
  }

  void dispatch(Map<String, Object> job) {
    UUID business = (UUID) job.get("business_id"), id = (UUID) job.get("id");
    // Keep consent changes and disconnect serialized with the final eligibility check and dispatch.
    tx.executeWithoutResult(status -> {
      lock(business);
      if (!Boolean.TRUE.equals(
          db.queryForObject(
              """
              select exists(select 1 from business_membership m join user_account u on u.id=m.user_id
                where m.business_id=? and m.role='OWNER' and u.status='ACTIVE')
              """,
              Boolean.class,
              business))) {
        finish(id, "CANCELLED", "SHOP_UNAVAILABLE");
        return;
      }
      var connections =
          db.queryForList("select * from whatsapp_connection where business_id=?", business);
      if (connections.isEmpty()) {
        finish(id, "CANCELLED", "DISCONNECTED");
        return;
      }
      var connection = connections.getFirst();
      String kind = (String) job.get("kind");
      boolean order = "ORDER".equals(kind);
      if (!Boolean.TRUE.equals(connection.get(order ? "orders_enabled" : "follow_enabled"))) {
        finish(id, "CANCELLED", "PAUSED");
        return;
      }
      List<String> values;
      if (order) {
        var orders =
            db.queryForList(
                """
                select o.*,b.name as shop_name from customer_order o join business_account b on b.id=o.business_id
                join whatsapp_order_consent c on c.order_id=o.id where o.id=? and o.business_id=?
                and o.order_status not in ('CANCELLED','REJECTED','EXPIRED')
                and (o.reservation_expires_at is null or o.reservation_expires_at>now() or o.payment_status in ('SUBMITTED','VERIFIED'))
                """,
                job.get("order_id"),
                business);
        if (orders.isEmpty()) {
          finish(id, "CANCELLED", "ORDER_CLOSED");
          return;
        }
        var o = orders.getFirst();
        String lines =
            db.queryForObject(
                "select string_agg(quantity::text||' x '||product_name, '; ' order by id) from customer_order_item where order_id=?",
                String.class,
                job.get("order_id"));
        values =
            List.of(
                shortText(o.get("shop_name").toString()),
                o.get("reference").toString(),
                shortText(lines),
                ((BigDecimal) o.get("total_amount")).toPlainString() + " XAF",
                origin + "/order-status/" + o.get("public_status_key"));
      } else {
        var customers =
            db.queryForList(
                "select c.*,b.name as shop_name from crm_customer c join business_account b on b.id=c.business_id where c.business_id=? and c.customer_id=? and c.phone=? and c.due",
                business,
                job.get("customer_id"),
                job.get("phone"));
        if (customers.isEmpty()) {
          finish(id, "CANCELLED", "NO_LONGER_ELIGIBLE");
          return;
        }
        var c = customers.getFirst();
        values =
            List.of(shortText(c.get("name").toString()), shortText(c.get("shop_name").toString()));
      }
      try {
        String provider =
            gateway.send(
                connection.get("phone_id").toString(),
                connection.get("token_cipher").toString(),
                job.get("phone").toString(),
                connection.get(order ? "order_template" : "follow_template").toString(),
                connection.get("language").toString(),
                values,
                id);
        db.update(
            "update whatsapp_message set status='SENT',provider_id=?,updated_at=now(),error_code=null where id=? and status='SENDING'",
            provider,
            id);
      } catch (WhatsAppGateway.ProviderFailure failure) {
        finish(id, failure.status >= 500 ? "UNKNOWN" : "FAILED", "META_HTTP_" + failure.status);
      } catch (Exception failure) {
        finish(id, "UNKNOWN", "DELIVERY_UNCONFIRMED");
      }
    });
  }

  static String shortText(String value) {
    if (value == null) return "Order";
    String text = value.replaceAll("[\\r\\n\\t]+", " ");
    return text.length() > 500 ? text.substring(0, 497) + "..." : text;
  }

  void finish(UUID id, String state, String code) {
    db.update(
        "update whatsapp_message set status=?,error_code=?,updated_at=now() where id=? and status='SENDING'",
        state,
        code,
        id);
  }
}
