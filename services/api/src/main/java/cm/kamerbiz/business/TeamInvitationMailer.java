package cm.kamerbiz.business;

import cm.kamerbiz.identity.MailFailure;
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
class TeamInvitationMailer {
  private final JavaMailSender mail;
  private final String origin;
  private final String sender;
  private final JdbcTemplate db;

  TeamInvitationMailer(
      JavaMailSender mail,
      JdbcTemplate db,
      @Value("${app.security.allowed-origin}") String origin,
      @Value("${app.notifications.sender}") String sender) {
    this.mail = mail;
    this.db = db;
    this.origin = origin;
    this.sender = sender;
  }

  @TransactionalEventListener
  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public void deliver(TeamController.InviteMail invite) {
    var active =
        db.queryForList(
            "select id from team_invitation where id=? and email_status='PENDING' and closed_at is null and expires_at>now() for update",
            invite.id());
    if (active.isEmpty()) return;
    var message = new SimpleMailMessage();
    message.setFrom(sender);
    message.setTo(invite.email());
    message.setSubject("KamerBiz · Team invitation / Invitation à une équipe");
    message.setText("Join your shop team / Rejoignez votre boutique\n" + origin + invite.path());
    try {
      mail.send(message);
      db.update(
          "update team_invitation set email_status='SENT',email_sent_at=now(),email_failure_at=null,email_failure_kind=null where id=?",
          invite.id());
    } catch (MailException e) {
      db.update(
          "update team_invitation set email_status='FAILED',email_failure_at=now(),email_failure_kind=? where id=?",
          MailFailure.kind(e),
          invite.id());
      org.slf4j.LoggerFactory.getLogger(getClass())
          .warn(
              "Team invitation email could not be delivered. The owner can share or renew the invitation.");
    }
  }
}
