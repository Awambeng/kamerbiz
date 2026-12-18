package cm.kamerbiz.business;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
@ConditionalOnProperty(name = "app.notifications.email-enabled", havingValue = "true")
class TeamInvitationMailer {
  private final JavaMailSender mail;
  private final String origin;
  private final String sender;

  TeamInvitationMailer(
      JavaMailSender mail,
      @Value("${app.security.allowed-origin}") String origin,
      @Value("${app.notifications.sender}") String sender) {
    this.mail = mail;
    this.origin = origin;
    this.sender = sender;
  }

  @TransactionalEventListener
  public void deliver(TeamController.InviteMail invite) {
    var message = new SimpleMailMessage();
    message.setFrom(sender);
    message.setTo(invite.email());
    message.setSubject("KamerBiz · Team invitation / Invitation à une équipe");
    message.setText("Join your shop team / Rejoignez votre boutique\n" + origin + invite.path());
    try {
      mail.send(message);
    } catch (MailException e) {
      org.slf4j.LoggerFactory.getLogger(getClass())
          .warn(
              "Team invitation email could not be delivered. The owner can share or renew the invitation.");
    }
  }
}
