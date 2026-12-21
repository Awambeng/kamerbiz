package cm.kamerbiz.business;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.UUID;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.*;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@Transactional
class TeamInvitationMailerIntegrationTest {
  @Autowired JdbcTemplate db;
  UUID invite;
  JavaMailSender sender = mock(JavaMailSender.class);
  TeamInvitationMailer worker;

  @BeforeEach
  void setup() {
    UUID business =
        db.queryForObject(
            "insert into business_account(id,name,slug,created_at) values(gen_random_uuid(),'Mail shop',?,now()) returning id",
            UUID.class,
            "mail-" + UUID.randomUUID());
    invite =
        db.queryForObject(
            "insert into team_invitation(business_id,email,role,refund_grant,export_grant,token_hash,email_status) values(?,'invite@example.invalid','STAFF',false,false,?,'PENDING') returning id",
            UUID.class,
            business,
            UUID.randomUUID().toString());
    worker =
        new TeamInvitationMailer(sender, db, "https://kamerbiz.test", "sender@example.invalid");
  }

  TeamController.InviteMail event() {
    return new TeamController.InviteMail(
        invite, "invite@example.invalid", "/join-team#synthetic-token");
  }

  @Test
  void acceptedInvitationIsRecordedAndDuplicateEventDoesNotResend() {
    worker.deliver(event());
    worker.deliver(event());
    verify(sender, times(1)).send(any(SimpleMailMessage.class));
    assertThat(
            db.queryForObject(
                "select email_status from team_invitation where id=?", String.class, invite))
        .isEqualTo("SENT");
    assertThat(
            db.queryForObject(
                "select email_sent_at is not null from team_invitation where id=?",
                Boolean.class,
                invite))
        .isTrue();
  }

  @Test
  void transportFailureIsRecordedWithoutRetainingLinkOrServerError() {
    doThrow(new MailAuthenticationException("private-token-and-password"))
        .when(sender)
        .send(any(SimpleMailMessage.class));
    worker.deliver(event());
    worker.deliver(event());
    verify(sender, times(1)).send(any(SimpleMailMessage.class));
    var row =
        db.queryForMap(
            "select email_status,email_failure_kind,email_failure_at from team_invitation where id=?",
            invite);
    assertThat(row.get("email_status")).isEqualTo("FAILED");
    assertThat(row.get("email_failure_kind")).isEqualTo("AUTHENTICATION");
    assertThat(row.get("email_failure_at")).isNotNull();
    assertThat(row.toString()).doesNotContain("private-token", "synthetic-token");
  }

  @Test
  void revokedAndExpiredInvitationsAreNotSent() {
    db.update("update team_invitation set closed_at=now() where id=?", invite);
    worker.deliver(event());
    verifyNoInteractions(sender);
    db.update(
        "update team_invitation set closed_at=null,expires_at=now()-interval '1 second' where id=?",
        invite);
    worker.deliver(event());
    verifyNoInteractions(sender);
  }
}
