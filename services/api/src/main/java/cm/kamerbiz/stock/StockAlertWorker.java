package cm.kamerbiz.stock;

import cm.kamerbiz.identity.MailFailure;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@ConditionalOnProperty(name = "app.notifications.email-enabled", havingValue = "true")
public class StockAlertWorker {
  private final JdbcTemplate db;
  private final JavaMailSender mail;
  private final String sender, origin;
  private final int retrySeconds;

  public StockAlertWorker(
      JdbcTemplate db,
      JavaMailSender mail,
      @Value("${app.notifications.sender}") String sender,
      @Value("${app.security.allowed-origin}") String origin,
      @Value("${app.notifications.retry-base-seconds:60}") int retrySeconds) {
    this.db = db;
    this.mail = mail;
    this.sender = sender;
    this.origin = origin;
    this.retrySeconds = retrySeconds;
    if (retrySeconds < 1 || retrySeconds > 3600)
      throw new IllegalArgumentException("Invalid retry interval.");
  }

  record Delivery(
      UUID id,
      String email,
      String language,
      String productName,
      String storeName,
      String slug,
      UUID productId) {}

  @Scheduled(
      fixedDelayString = "${app.stock-alerts.delay-ms:3000}",
      initialDelayString = "${app.stock-alerts.initial-delay-ms:3000}")
  @Transactional
  public void deliverNext() {
    var rows =
        db.query(
            """
            SELECT s.id,s.email,s.language,p.name AS product_name,b.name AS store_name,b.slug,p.id AS product_id
            FROM stock_alert_subscription s JOIN product p ON p.id=s.product_id JOIN business_account b ON b.id=p.business_id
            WHERE s.state='ACTIVE' AND s.expires_at>now() AND s.attempts<8 AND s.next_attempt<=now() AND p.stock_quantity>0 AND
            """
                + StockAlertService.VISIBLE
                + " ORDER BY s.next_attempt,s.id LIMIT 1 FOR UPDATE OF s SKIP LOCKED",
            (rs, n) ->
                new Delivery(
                    rs.getObject("id", UUID.class),
                    rs.getString("email"),
                    rs.getString("language"),
                    rs.getString("product_name"),
                    rs.getString("store_name"),
                    rs.getString("slug"),
                    rs.getObject("product_id", UUID.class)));
    if (rows.isEmpty()) return;
    var r = rows.getFirst();
    String token = StockAlertService.token();
    db.update(
        "INSERT INTO stock_alert_unsubscribe_token(token_hash,subscription_id) VALUES(?,?)",
        StockAlertService.hash(token),
        r.id());
    boolean fr = r.language().equals("fr");
    var message = new SimpleMailMessage();
    message.setFrom(sender);
    message.setTo(r.email());
    message.setSubject(
        fr
            ? "Un produit est de nouveau disponible · KamerBiz"
            : "A product is back in stock · KamerBiz");
    message.setText(
        r.productName()
            + " · "
            + r.storeName()
            + "\n\n"
            + (fr
                ? "De nouveau disponible. Le stock peut changer ; cette alerte ne réserve aucun article."
                : "Back in stock. Availability may change; this alert does not reserve an item.")
            + "\n"
            + origin
            + "/store/"
            + r.slug()
            + "/p/"
            + r.productId()
            + "\n\n"
            + (fr ? "Alerte unique. Se désinscrire : " : "One-time alert. Unsubscribe: ")
            + origin
            + "/stock-alerts/"
            + token);
    try {
      mail.send(message);
      db.update(
          "UPDATE stock_alert_subscription SET state='SENT',sent_at=now(),failure_kind=null WHERE id=?",
          r.id());
    } catch (MailException failure) {
      db.update(
          """
          UPDATE stock_alert_subscription SET attempts=attempts+1,
            next_attempt=now()+interval '1 second'*?*power(2,attempts),failure_kind=? WHERE id=?
          """,
          retrySeconds,
          MailFailure.kind(failure),
          r.id());
    }
  }
}
