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
  private final String origin;
  private final int retrySeconds;

  public NotificationMailer(
      JdbcTemplate db,
      JavaMailSender mailer,
      @Value("${app.notifications.sender}") String sender,
      @Value("${app.security.allowed-origin}") String origin,
      @Value("${app.notifications.retry-base-seconds:60}") int retrySeconds) {
    this.db = db;
    this.mailer = mailer;
    this.sender = sender;
    this.origin = origin;
    if (retrySeconds < 1 || retrySeconds > 3600)
      throw new IllegalArgumentException("Email retry interval must be 1–3600 seconds");
    this.retrySeconds = retrySeconds;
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
              and u.status='ACTIVE' and u.email_verified and nullif(btrim(u.email),'') is not null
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
        "Open your KamerBiz workspace to view your notification.\nOuvrez votre espace KamerBiz pour consulter votre notification.\n"
            + origin);
    try {
      mailer.send(message);
      db.update(
          "update account_notification set email_sent_at=now(),email_failure_at=null,email_failure_kind=null where id=?",
          recipient.id());
    } catch (MailException failure) {
      db.update(
          """
          update account_notification set email_next_attempt=now()+ interval '1 second' * ? * power(2,email_attempts),
          email_attempts=email_attempts+1,email_failure_at=now(),email_failure_kind=? where id=?
          """,
          retrySeconds,
          MailFailure.kind(failure),
          recipient.id());
    }
  }

  private record Recipient(UUID id, String email) {}
}
