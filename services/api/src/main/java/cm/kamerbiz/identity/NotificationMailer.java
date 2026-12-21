package cm.kamerbiz.identity;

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
public class NotificationMailer {
  private final JdbcTemplate db;
  private final JavaMailSender mailer;
  private final String sender;

  public NotificationMailer(
      JdbcTemplate db, JavaMailSender mailer, @Value("${app.notifications.sender}") String sender) {
    this.db = db;
    this.mailer = mailer;
    this.sender = sender;
  }

  @Scheduled(fixedDelayString = "${app.notifications.email-delay:3000}")
  @Transactional
  public void deliverNext() {
    var queue =
        db.query(
            """
            select n.id,u.email from account_notification n join user_account u on n.user_id=u.id
            where n.kind not in ('COMMISSION_REMINDER','WEEKLY_SUMMARY') and n.email_sent_at is null and n.email_attempts<8 and n.email_next_attempt<=now()
              and n.created_at >= now()-interval '7 days'
              and u.status='ACTIVE' and u.email_verified and u.email is not null
            order by n.email_next_attempt,n.id limit 1 for update of n skip locked
            """,
            (rs, row) -> new Recipient(rs.getObject("id", UUID.class), rs.getString("email")));
    if (queue.isEmpty()) return;
    Recipient recipient = queue.getFirst();
    SimpleMailMessage message = new SimpleMailMessage();
    message.setFrom(sender);
    message.setTo(recipient.email());
    message.setSubject("KamerBiz · Account update / Mise à jour");
    message.setText(
        "Open your KamerBiz workspace to view your notification.\nOuvrez votre espace KamerBiz pour consulter votre notification.");
    try {
      mailer.send(message);
      db.update("update account_notification set email_sent_at=now() where id=?", recipient.id());
    } catch (MailException failure) {
      db.update(
          """
          update account_notification set email_next_attempt=now()+ interval '1 minute' * power(2,email_attempts),
          email_attempts=email_attempts+1 where id=?
          """,
          recipient.id());
    }
  }

  private record Recipient(UUID id, String email) {}
}
