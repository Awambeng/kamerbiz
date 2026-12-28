package cm.kamerbiz.stock;

import cm.kamerbiz.identity.MailFailure;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
@ConditionalOnProperty(name = "app.notifications.email-enabled", havingValue = "true")
public class StockAlertMailer {
  private final JdbcTemplate db;
  private final JavaMailSender mail;
  private final String sender, origin;

  public StockAlertMailer(
      JdbcTemplate db,
      JavaMailSender mail,
      @Value("${app.notifications.sender}") String sender,
      @Value("${app.security.allowed-origin}") String origin) {
    this.db = db;
    this.mail = mail;
    this.sender = sender;
    this.origin = origin;
  }

  record Recipient(UUID id, String email, String language, String productName, String storeName) {}

  @TransactionalEventListener
  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public void confirmation(StockAlertService.Confirmation event) {
    var rows =
        db.query(
            """
            SELECT s.id,s.email,s.language,p.name AS product_name,b.name AS store_name
            FROM stock_alert_subscription s JOIN product p ON p.id=s.product_id JOIN business_account b ON b.id=p.business_id
            WHERE s.id=? AND s.confirmation_hash=? AND s.state='PENDING' AND s.confirmation_status='PENDING'
              AND s.confirmation_expires_at>now() FOR UPDATE OF s
            """,
            (rs, n) ->
                new Recipient(
                    rs.getObject("id", UUID.class),
                    rs.getString("email"),
                    rs.getString("language"),
                    rs.getString("product_name"),
                    rs.getString("store_name")),
            event.id(),
            StockAlertService.hash(event.token()));
    if (rows.isEmpty()) return;
    var r = rows.getFirst();
    boolean fr = r.language().equals("fr");
    var message = new SimpleMailMessage();
    message.setFrom(sender);
    message.setTo(r.email());
    message.setSubject(
        fr ? "Confirmez votre alerte de stock · KamerBiz" : "Confirm your stock alert · KamerBiz");
    message.setText(
        (fr ? "Confirmez une alerte pour " : "Confirm one stock alert for ")
            + r.productName()
            + " · "
            + r.storeName()
            + "\n\n"
            + origin
            + "/stock-alerts/"
            + event.token()
            + "\n\n"
            + (fr
                ? "Ce lien expire dans 24 heures. Vous pouvez aussi annuler depuis cette page. Si vous n’avez rien demandé, ignorez ce message."
                : "This link expires in 24 hours. You can also cancel from this page. If you did not request this, ignore this message."));
    try {
      mail.send(message);
      db.update(
          "UPDATE stock_alert_subscription SET confirmation_status='SENT',failure_kind=null WHERE id=?",
          r.id());
    } catch (MailException failure) {
      db.update(
          "UPDATE stock_alert_subscription SET confirmation_status='FAILED',failure_kind=? WHERE id=?",
          MailFailure.kind(failure),
          r.id());
    }
  }
}
