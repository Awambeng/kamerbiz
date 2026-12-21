package cm.kamerbiz.identity;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest(
    properties = {"app.notifications.email-enabled=true", "management.health.mail.enabled=false"})
@AutoConfigureMockMvc
@Transactional
class EmailDeliveryIntegrationTest {
  @Autowired JdbcTemplate db;
  @Autowired IdentityService identities;
  @Autowired EmailDeliveryController delivery;
  @Autowired MockMvc http;
  @MockitoBean NotificationMailer worker;
  @MockitoBean JavaMailSender sender;
  Jwt admin = user(), other = user();
  UUID owner, recipient;

  static Jwt user() {
    return Jwt.withTokenValue("synthetic")
        .header("alg", "none")
        .issuer("https://email.test")
        .subject(UUID.randomUUID().toString())
        .build();
  }

  @BeforeEach
  void setup() {
    owner = identities.synchronize(admin).getId();
    recipient = identities.synchronize(other).getId();
    db.update(
        "insert into user_platform_role(id,user_id,role) values(gen_random_uuid(),?,'PLATFORM_ADMIN')",
        owner);
    db.update(
        "update user_account set email='private-recipient@example.invalid',email_verified=true where id=?",
        recipient);
  }

  UUID notification(int attempts) {
    return db.queryForObject(
        "insert into account_notification(user_id,kind,reference,email_attempts,email_failure_kind) values(?,'NEW_ORDER','PRIVATE-REFERENCE',?,'TRANSPORT') returning id",
        UUID.class,
        recipient,
        attempts);
  }

  @Test
  void onlyAdministratorsCanInspectOrRetryEmail() throws Exception {
    UUID id = notification(8);
    http.perform(get("/api/v1/admin/email-delivery")).andExpect(status().isUnauthorized());
    http.perform(get("/api/v1/admin/email-delivery").with(jwt().jwt(other)))
        .andExpect(status().isForbidden());
    http.perform(post("/api/v1/admin/email-delivery/" + id + "/retry").with(jwt().jwt(other)))
        .andExpect(status().isForbidden());
    http.perform(get("/api/v1/admin/email-delivery").with(jwt().jwt(admin)).param("status", "bad"))
        .andExpect(status().isBadRequest());
    http.perform(get("/api/v1/admin/email-delivery").with(jwt().jwt(admin)).param("page", "-1"))
        .andExpect(status().isBadRequest());
  }

  @Test
  void monitorMasksRecipientsAndNeverReturnsSensitiveMessageData() throws Exception {
    notification(8);
    String json =
        http.perform(get("/api/v1/admin/email-delivery").with(jwt().jwt(admin)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.enabled").value(true))
            .andReturn()
            .getResponse()
            .getContentAsString();
    assertThat(json)
        .contains("p***@example.invalid", "FAILED", "TRANSPORT")
        .doesNotContain("private-recipient@", "PRIVATE-REFERENCE", "password", "join-team", "key=");
  }

  @Test
  void retryIsAuditedOnceAndStaleDuplicateRequestsAreRejected() {
    UUID id = notification(8);
    delivery.retry(admin, id);
    assertThat(
            db.queryForObject(
                "select email_attempts from account_notification where id=?", Integer.class, id))
        .isZero();
    assertThat(
            db.queryForObject(
                "select count(*) from platform_audit where target_id=? and action='EMAIL_RETRY'",
                Integer.class,
                id))
        .isOne();
    assertThatThrownBy(() -> delivery.retry(admin, id)).isInstanceOf(ResponseStatusException.class);
  }

  @Test
  void sentExpiredUnverifiedSuspendedAndInAppOnlyMessagesCannotBeRetried() {
    UUID id = notification(8);
    db.update("update account_notification set email_sent_at=now() where id=?", id);
    assertThatThrownBy(() -> delivery.retry(admin, id)).isInstanceOf(ResponseStatusException.class);
    db.update(
        "update account_notification set email_sent_at=null,created_at=now()-interval '8 days' where id=?",
        id);
    assertThatThrownBy(() -> delivery.retry(admin, id)).isInstanceOf(ResponseStatusException.class);
    db.update(
        "update account_notification set created_at=now(),kind='COMMISSION_REMINDER' where id=?",
        id);
    assertThatThrownBy(() -> delivery.retry(admin, id)).isInstanceOf(ResponseStatusException.class);
    db.update("update account_notification set kind='NEW_ORDER' where id=?", id);
    db.update("update user_account set email_verified=false where id=?", recipient);
    assertThatThrownBy(() -> delivery.retry(admin, id)).isInstanceOf(ResponseStatusException.class);
    db.update(
        "update user_account set email_verified=true,status='SUSPENDED' where id=?", recipient);
    assertThatThrownBy(() -> delivery.retry(admin, id)).isInstanceOf(ResponseStatusException.class);
  }

  @Test
  void disabledEmailCannotBeRequeuedAndReportsItsState() {
    UUID id = notification(8);
    var disabled = new EmailDeliveryController(db, identities, false);
    assertThat(disabled.list(admin, "ATTENTION", 0).enabled()).isFalse();
    assertThatThrownBy(() -> disabled.retry(admin, id)).isInstanceOf(ResponseStatusException.class);
  }

  @Test
  void filtersAndPaginationAreStable() {
    var ids = new HashSet<UUID>();
    for (int i = 0; i < 51; i++) ids.add(notification(8));
    var first = delivery.list(admin, "FAILED", 0);
    var second = delivery.list(admin, "FAILED", 1);
    assertThat(first.entries()).hasSize(50);
    assertThat(first.hasNext()).isTrue();
    Set<Object> pageIds = new HashSet<>();
    first.entries().forEach(r -> pageIds.add(r.get("id")));
    assertThat(second.entries()).noneMatch(r -> pageIds.contains(r.get("id")));
    assertThat(delivery.list(admin, "SENT", 0).entries()).noneMatch(r -> ids.contains(r.get("id")));
  }

  @Test
  void invitationFailureIsVisibleButItsTokenCannotBeAutomaticallyRetried() {
    UUID business =
        db.queryForObject(
            "insert into business_account(id,name,slug,created_at) values(gen_random_uuid(),'Mail fixture',?,now()) returning id",
            UUID.class,
            "mail-" + UUID.randomUUID());
    UUID id =
        db.queryForObject(
            "insert into team_invitation(business_id,email,role,refund_grant,export_grant,token_hash,email_status,email_failure_kind,email_failure_at) values(?,'invite@example.invalid','STAFF',false,false,?,'FAILED','TRANSPORT',now()) returning id",
            UUID.class,
            business,
            UUID.randomUUID().toString());
    assertThat(delivery.list(admin, "FAILED", 0).entries())
        .anySatisfy(r -> {
          assertThat(r.get("id")).isEqualTo(id);
          assertThat(r.get("kind")).isEqualTo("INVITATION");
          assertThat(r.get("canRetry")).isEqualTo(false);
        });
    assertThatThrownBy(() -> delivery.retry(admin, id)).isInstanceOf(ResponseStatusException.class);
  }

  @Test
  @Transactional(propagation = Propagation.NOT_SUPPORTED)
  void simultaneousRetriesOnlyRequeueAndAuditOnce() throws Exception {
    UUID id = notification(8);
    try (var pool = Executors.newFixedThreadPool(2)) {
      var barrier = new CyclicBarrier(2);
      Callable<Integer> action =
          () -> {
            barrier.await(5, TimeUnit.SECONDS);
            try {
              delivery.retry(admin, id);
              return 204;
            } catch (ResponseStatusException error) {
              return error.getStatusCode().value();
            }
          };
      var first = pool.submit(action);
      var second = pool.submit(action);
      assertThat(List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS)))
          .containsExactlyInAnyOrder(204, 409);
      assertThat(
              db.queryForObject(
                  "select count(*) from platform_audit where target_id=? and action='EMAIL_RETRY'",
                  Integer.class,
                  id))
          .isOne();
    } finally {
      db.update("delete from platform_audit where actor_id=?", owner);
      db.update("delete from account_notification where user_id=?", recipient);
      db.update("delete from user_platform_role where user_id in (?,?)", owner, recipient);
      db.update("delete from user_account where id in (?,?)", owner, recipient);
    }
  }
}
