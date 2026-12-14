package cm.kamerbiz.identity;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@Transactional
class NotificationMailerIntegrationTest {
  @Autowired JdbcTemplate db;

  @Test
  void recordsRetryAndOnlyDeliversEligibleVerifiedNotifications() {
    var id = UUID.randomUUID();
    var mail = mock(JavaMailSender.class);
    db.update(
        """
        insert into user_account(id,identity_issuer,identity_subject,email,created_at,updated_at)
        values(?,'https://synthetic.test',?,'fixture@example.test',now(),now())
        """,
        id,
        id.toString());
    db.update(
        "insert into account_notification(user_id,kind,reference,email_next_attempt) values(?,'NEW_ORDER','SYN-42','2000-01-01')",
        id);
    var worker = new NotificationMailer(db, mail, "pilot@example.test");
    // Isolate other synthetic recipients inside this rollback-only test transaction.
    db.update(
        "update account_notification set email_next_attempt=now()+interval '1 hour' where user_id<>?",
        id);
    worker.deliverNext();
    verifyNoInteractions(mail);
    db.update("update user_account set email_verified=true where id=?", id);
    doThrow(new MailSendException("Synthetic outage"))
        .doNothing()
        .when(mail)
        .send(any(SimpleMailMessage.class));
    worker.deliverNext();
    assertThat(
            db.queryForObject(
                "select email_attempts from account_notification where user_id=?",
                Integer.class,
                id))
        .isOne();
    worker.deliverNext();
    verify(mail, times(1)).send(any(SimpleMailMessage.class));
    db.update("update account_notification set email_next_attempt=now() where user_id=?", id);
    worker.deliverNext();
    worker.deliverNext();
    var sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
    verify(mail, times(2)).send(sent.capture());
    assertThat(sent.getValue().getTo()).containsExactly("fixture@example.test");
    assertThat(sent.getValue().getText()).doesNotContain("SYN-42");
    assertThat(
            db.queryForObject(
                "select email_sent_at is not null from account_notification where user_id=?",
                Boolean.class,
                id))
        .isTrue();
  }
}
