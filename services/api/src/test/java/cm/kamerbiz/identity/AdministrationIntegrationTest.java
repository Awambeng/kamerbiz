package cm.kamerbiz.identity;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import cm.kamerbiz.business.BusinessService;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
class AdministrationIntegrationTest {
  @Autowired IdentityService identities;
  @Autowired BusinessService businesses;
  @Autowired JdbcTemplate db;
  @Autowired MockMvc http;

  private Jwt token() {
    return Jwt.withTokenValue("synthetic")
        .issuer("https://identity.example.test")
        .subject(UUID.randomUUID().toString())
        .header("alg", "none")
        .issuedAt(Instant.now())
        .expiresAt(Instant.now().plusSeconds(300))
        .build();
  }

  @Test
  void adminSuspensionRequiresLocalRoleAndPreventsAccessWithExistingToken() throws Exception {
    Jwt actor = token(), vendor = token();
    var store =
        businesses.create(
            vendor, new BusinessService.CreateBusinessRequest("Synthetic isolated shop"));
    var actorId = identities.synchronize(actor).getId();
    var vendorId = identities.synchronize(vendor).getId();
    var suspend =
        patch("/api/v1/admin/users/{id}/status", vendorId)
            .with(jwt().jwt(actor))
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"status\":\"SUSPENDED\",\"reason\":\"Synthetic moderation\"}");
    http.perform(suspend).andExpect(status().isForbidden());
    db.update(
        "insert into user_platform_role values(gen_random_uuid(),?,'PLATFORM_ADMIN')", actorId);
    http.perform(suspend).andExpect(status().isNoContent());
    http.perform(suspend).andExpect(status().isNoContent());
    http.perform(get("/api/v1/businesses/{id}", store.id()).with(jwt().jwt(vendor)))
        .andExpect(status().isForbidden());
    http.perform(get("/api/v1/account").with(jwt().jwt(vendor))).andExpect(status().isForbidden());
    http.perform(get("/api/v1/admin/audit").with(jwt().jwt(actor)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[*].targetId", org.hamcrest.Matchers.hasItem(vendorId.toString())));
    assertThat(
            db.queryForObject(
                "select count(*) from platform_audit where target_id=?", Integer.class, vendorId))
        .isOne();
    http.perform(
            patch("/api/v1/admin/users/{id}/status", vendorId)
                .with(jwt().jwt(actor))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"status\":\"ACTIVE\",\"reason\":\"Restored\"}"))
        .andExpect(status().isNoContent());
    http.perform(get("/api/v1/account").with(jwt().jwt(vendor)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.platformAdmin").value(false));
    http.perform(get("/api/v1/admin/summary").with(jwt().jwt(actor)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.completedOrders").isNumber());
  }

  @Test
  @Transactional
  void notificationsBelongToRecipientAndReadCanBeRetried() throws Exception {
    Jwt recipient = token(), other = token();
    UUID account = identities.synchronize(recipient).getId();
    var id =
        db.queryForObject(
            "insert into account_notification(user_id,kind,reference) values(?,'NEW_ORDER','TEST') returning id",
            UUID.class,
            account);
    http.perform(post("/api/v1/account/notifications/{id}/read", id).with(jwt().jwt(other)))
        .andExpect(status().isNotFound());
    http.perform(get("/api/v1/account/notifications").with(jwt().jwt(other)))
        .andExpect(jsonPath("$").isEmpty());
    http.perform(get("/api/v1/account/notifications?unreadOnly=true").with(jwt().jwt(recipient)))
        .andExpect(jsonPath("$.length()").value(1));
    for (int i = 0; i < 2; i++)
      http.perform(post("/api/v1/account/notifications/{id}/read", id).with(jwt().jwt(recipient)))
          .andExpect(status().isNoContent());
    http.perform(get("/api/v1/account/notifications").with(jwt().jwt(recipient)))
        .andExpect(jsonPath("$[0].readAt").exists())
        .andExpect(jsonPath("$[0].destination").doesNotExist());
    http.perform(get("/api/v1/account/notifications?unreadOnly=true").with(jwt().jwt(recipient)))
        .andExpect(jsonPath("$").isEmpty());
  }

  @Test
  @Transactional
  void marksAllUnreadPagesForOneAccountAndDoesNotAffectOtherAccounts() throws Exception {
    Jwt recipient = token(), other = token();
    var recipientId = identities.synchronize(recipient).getId();
    var otherId = identities.synchronize(other).getId();
    db.update(
        "insert into account_notification(user_id,kind,reference) select ?, 'NEW_ORDER', n::text from generate_series(1,55) n",
        recipientId);
    db.update(
        "insert into account_notification(user_id,kind,reference) values(?, 'NEW_ORDER', 'unrelated')",
        otherId);
    http.perform(get("/api/v1/account/notifications/unread").with(jwt().jwt(recipient)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.count").value(55));
    for (int i = 0; i < 2; i++) {
      http.perform(post("/api/v1/account/notifications/read-all").with(jwt().jwt(recipient)))
          .andExpect(status().isNoContent());
    }
    http.perform(get("/api/v1/account/notifications/unread").with(jwt().jwt(recipient)))
        .andExpect(jsonPath("$.count").value(0));
    http.perform(get("/api/v1/account/notifications/unread").with(jwt().jwt(other)))
        .andExpect(jsonPath("$.count").value(1));
  }

  @Test
  void simultaneousFirstRequestsUseOneIdentity() throws Exception {
    Jwt user = token();
    var barrier = new CyclicBarrier(2);
    Callable<UUID> login =
        () -> {
          barrier.await(5, TimeUnit.SECONDS);
          return identities.synchronize(user).getId();
        };
    try (var pool = Executors.newFixedThreadPool(2)) {
      var a = pool.submit(login);
      var b = pool.submit(login);
      assertThat(a.get(10, TimeUnit.SECONDS)).isEqualTo(b.get(10, TimeUnit.SECONDS));
    }
  }
}
