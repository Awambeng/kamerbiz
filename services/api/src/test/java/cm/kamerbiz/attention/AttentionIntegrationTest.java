package cm.kamerbiz.attention;

import static org.assertj.core.api.Assertions.*;

import cm.kamerbiz.agents.*;
import cm.kamerbiz.business.*;
import cm.kamerbiz.catalog.*;
import cm.kamerbiz.identity.*;
import cm.kamerbiz.orders.*;
import java.math.BigDecimal;
import java.time.*;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
@org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
@Transactional
class AttentionIntegrationTest {
  @Autowired org.springframework.test.web.servlet.MockMvc http;
  @Autowired javax.sql.DataSource dataSource;
  @Autowired AttentionService attention;
  @Autowired IdentityService identities;
  @Autowired BusinessService businesses;
  @Autowired ProductRepository products;
  @Autowired AgentNetworkService agents;
  @Autowired ShopSaleController sales;
  @Autowired CommissionService ledger;
  @Autowired NotificationController notices;
  @Autowired JdbcTemplate db;
  Jwt owner = user(), agent = user(), other = user();
  UUID business, ownerId, agentId;
  String code;
  Product product;
  LocalDate today = LocalDate.now(AttentionService.ZONE);

  static Jwt user() {
    return Jwt.withTokenValue("synthetic")
        .header("alg", "none")
        .issuer("https://attention.test")
        .subject(UUID.randomUUID().toString())
        .build();
  }

  @BeforeEach
  void setup() {
    business =
        businesses
            .create(
                owner, new BusinessService.CreateBusinessRequest("Attention " + UUID.randomUUID()))
            .id();
    ownerId = identities.synchronize(owner).getId();
    agentId = identities.synchronize(agent).getId();
    identities.synchronize(other);
    product =
        products.saveAndFlush(
            new Product(
                business,
                "ATT",
                "Synthetic product",
                null,
                null,
                new BigDecimal("1000"),
                30,
                null));
    agents.enroll(agent, new AgentNetworkService.ProfileUpdate("600000001", "Synthetic agent"));
    code = agents.profile(agent).salesCode();
    agents.configure(
        owner,
        business,
        product.getId(),
        new AgentNetworkService.Terms(true, "FIXED", new BigDecimal("100"), ""));
  }

  UUID sale(LocalDate due) {
    var input =
        new ShopSaleController.Input(
            List.of(new ShopSaleController.Selection(product.getId(), 1)),
            "CASH",
            "",
            "",
            "",
            "",
            code);
    var quote = sales.preview(owner, business, input);
    var result =
        sales.record(
            owner,
            business,
            new ShopSaleController.RecordRequest(input, UUID.randomUUID(), quote.quoteKey(), true));
    UUID commission =
        db.queryForObject(
            "select id from agent_commission where order_id=?", UUID.class, result.orderId());
    if (due != null) db.update("update agent_commission set due_on=? where id=?", due, commission);
    return commission;
  }

  void generate(LocalDate date) {
    for (int i = 0; i < 30; i++) {
      int n = attention.generate(date);
      if (n == 0) break;
    }
  }

  long count(UUID user, String kind) {
    return db.queryForObject(
        "select count(*) from account_attention_notice where business_id=? and user_id=? and kind=?",
        Long.class,
        business,
        user,
        kind);
  }

  @Test
  void attentionPreferencesValidateHttpInputAndRequireAuthentication() throws Exception {
    http.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(
                "/api/v1/account/attention-preferences"))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.status()
                .isUnauthorized());
    http.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put(
                    "/api/v1/account/attention-preferences")
                .with(
                    org.springframework.security.test.web.servlet.request
                        .SecurityMockMvcRequestPostProcessors.jwt()
                        .jwt(owner))
                .contentType("application/json")
                .content("{\"weeklySummaries\":true,\"expectedRevision\":0}"))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.status()
                .isBadRequest());
    http.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(
                    "/api/v1/businesses/" + business + "/weekly-summary")
                .with(
                    org.springframework.security.test.web.servlet.request
                        .SecurityMockMvcRequestPostProcessors.jwt()
                        .jwt(agent)))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.status()
                .isForbidden());
  }

  @Test
  void newAttentionKindsNeverUseTheGenericEmailQueue() {
    db.update("update account_notification set email_next_attempt=now()+interval '100 days'");
    db.update(
        "update user_account set email='attention@example.invalid',email_verified=true where id in (?,?)",
        ownerId,
        agentId);
    sale(today);
    generate(today);
    db.update(
        "update account_notification set email_next_attempt=now()+interval '100 days' where kind not in ('COMMISSION_REMINDER','WEEKLY_SUMMARY')");
    var mailer = org.mockito.Mockito.mock(org.springframework.mail.javamail.JavaMailSender.class);
    new NotificationMailer(db, mailer, "test@example.invalid", "https://kamerbiz.test", 60)
        .deliverNext();
    org.mockito.Mockito.verifyNoInteractions(mailer);
    assertThat(count(ownerId, "REMINDER")).isOne();
  }

  @Test
  void anotherSchedulerHoldingTheLockSkipsWithoutPartialNoticesAndRetryRecovers() throws Exception {
    sale(today);
    try (var connection = dataSource.getConnection()) {
      connection.setAutoCommit(false);
      try (var statement = connection.createStatement()) {
        statement.execute(
            "select pg_advisory_xact_lock(hashtextextended('account-attention-generation',0))");
        assertThat(attention.generate(today)).isZero();
        assertThat(
                db.queryForObject(
                    "select count(*) from account_attention_notice where user_id=? and kind='REMINDER'",
                    Integer.class,
                    ownerId))
            .isZero();
      } finally {
        connection.rollback();
      }
    }
    generate(today);
    assertThat(
            db.queryForObject(
                "select count(*) from account_attention_notice where user_id=? and kind='REMINDER'",
                Integer.class,
                ownerId))
        .isEqualTo(1);
    generate(today);
    assertThat(
            db.queryForObject(
                "select count(*) from account_attention_notice where user_id=? and kind='REMINDER'",
                Integer.class,
                ownerId))
        .isEqualTo(1);
  }

  @Test
  void remindersGroupEntriesAndDoNotDuplicateOnRetry() {
    sale(today);
    sale(today.plusDays(1));
    generate(today);
    generate(today);
    assertThat(
            db.queryForObject(
                "select count(*) from account_attention_notice where user_id=? and kind='REMINDER'",
                Integer.class,
                ownerId))
        .isOne();
    assertThat(count(agentId, "REMINDER")).isOne();
    assertThat(notices.list(agent, 0))
        .filteredOn(r -> "COMMISSION_REMINDER".equals(r.get("kind")))
        .singleElement()
        .satisfies(r -> {
          assertThat(r.get("scheduledAmount")).isEqualTo("200");
          assertThat(r.get("destination")).isEqualTo("/agent?tab=activity");
        });
  }

  @Test
  void dueTomorrowAndDueTodayCanEachHaveOneNotice() {
    sale(today.plusDays(1));
    generate(today);
    generate(today.plusDays(1));
    assertThat(count(agentId, "REMINDER")).isEqualTo(2);
  }

  @Test
  void continuingOverdueBalancesUseWeeklyCadence() {
    sale(today.minusDays(3));
    generate(today);
    generate(today.plusDays(1));
    assertThat(count(agentId, "REMINDER")).isOne();
    generate(today.plusDays(7));
    assertThat(count(agentId, "REMINDER")).isEqualTo(2);
  }

  @Test
  void undatedFutureAndDisputedCommissionsDoNotCreateReminders() {
    sale(null);
    sale(today.plusDays(2));
    UUID disputed = sale(today);
    ledger.dispute(agent, disputed, "Synthetic dispute");
    generate(today);
    assertThat(count(agentId, "REMINDER")).isZero();
  }

  @Test
  void paidBalancesStopFutureRemindersAndResolveCurrentMessage() {
    UUID c = sale(today);
    generate(today);
    ledger.recordPayout(
        owner,
        business,
        new CommissionService.PayoutRequest(
            agentId,
            List.of(c),
            new BigDecimal("100"),
            "CASH",
            "TEST-" + UUID.randomUUID(),
            today,
            UUID.randomUUID()));
    generate(today.plusDays(1));
    assertThat(count(agentId, "REMINDER")).isOne();
    assertThat(notices.list(agent, 0))
        .filteredOn(r -> "COMMISSION_REMINDER".equals(r.get("kind")))
        .singleElement()
        .satisfies(r -> assertThat(new BigDecimal((String) r.get("scheduledAmount"))).isZero());
  }

  @Test
  void preferencesArePerUserAndRejectStaleWrites() {
    var initial = attention.preferences(owner);
    assertThat(initial.revision()).isZero();
    attention.update(owner, false, false, 0);
    assertThatThrownBy(() -> attention.update(owner, true, true, 0))
        .isInstanceOf(ResponseStatusException.class);
    assertThat(attention.preferences(agent).paymentReminders()).isTrue();
    sale(today);
    generate(today);
    assertThat(
            db.queryForObject(
                "select count(*) from account_attention_notice where user_id=? and kind='REMINDER'",
                Integer.class,
                ownerId))
        .isZero();
    assertThat(count(agentId, "REMINDER")).isOne();
  }

  @Test
  void suspendedRecipientsReceiveNothing() {
    sale(today);
    db.update("update user_account set status='SUSPENDED' where id=?", agentId);
    generate(today);
    assertThat(count(agentId, "REMINDER")).isZero();
    assertThat(
            db.queryForObject(
                "select count(*) from account_attention_notice where user_id=? and kind='REMINDER'",
                Integer.class,
                ownerId))
        .isOne();
  }

  @Test
  void permissionRemovalHidesNoticeDetailsAndDestination() {
    sale(today);
    generate(today);
    db.update(
        "delete from business_membership where business_id=? and user_id=?", business, ownerId);
    assertThat(notices.list(owner, 0))
        .filteredOn(r -> "COMMISSION_REMINDER".equals(r.get("kind")))
        .singleElement()
        .satisfies(r -> {
          assertThat(r.get("businessName")).isNull();
          assertThat(r.get("scheduledAmount")).isNull();
          assertThat(r.get("destination")).isNull();
        });
  }

  @Test
  void unrelatedUsersAndStaffCannotReadWeeklyFinance() {
    var user = identities.synchronize(other);
    assertThatThrownBy(() -> attention.weekly(other, business, null))
        .isInstanceOf(AccessDeniedException.class);
    for (String role : List.of("STAFF", "MANAGER")) {
      db.update(
          "insert into business_membership(id,business_id,user_id,role,created_at) values(gen_random_uuid(),?,?,?,now()) on conflict(business_id,user_id) do update set role=excluded.role",
          business,
          user.getId(),
          role);
      assertThatThrownBy(() -> attention.weekly(other, business, null))
          .isInstanceOf(AccessDeniedException.class);
    }
  }

  @Test
  void weeklyTotalsUseMondayBoundariesAndKeepCurrentAttentionSeparate() {
    UUID c = sale(today);
    UUID order =
        db.queryForObject("select order_id from agent_commission where id=?", UUID.class, c);
    LocalDate week = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).minusWeeks(1);
    db.update(
        "update customer_order set created_at=? where id=?",
        week.atStartOfDay(AttentionService.ZONE).toOffsetDateTime(),
        order);
    var summary = attention.weekly(owner, business, week);
    assertThat(summary.from()).isEqualTo(week);
    assertThat(summary.to()).isEqualTo(week.plusDays(6));
    assertThat(summary.current().orders()).isOne();
    assertThat(new BigDecimal(summary.current().netSales())).isEqualByComparingTo("1000");
    assertThat(summary.previous().orders()).isZero();
    assertThat(new BigDecimal(summary.payable())).isEqualByComparingTo("100");
    db.update("update customer_order set order_status='REJECTED' where id=?", order);
    var rejected = attention.weekly(owner, business, week);
    assertThat(rejected.current().orders()).isOne();
    assertThat(new BigDecimal(rejected.current().netSales())).isZero();
  }

  @Test
  void weeklyNoticesSkipNewEmptyShopsAndAreOncePerCompletedWeek() {
    generate(today);
    assertThat(count(ownerId, "WEEKLY")).isZero();
    db.update(
        "update business_account set created_at=now()-interval '20 days' where id=?", business);
    db.update("update product set stock_quantity=2 where id=?", product.getId());
    generate(today);
    generate(today);
    assertThat(count(ownerId, "WEEKLY")).isOne();
    assertThat(count(agentId, "WEEKLY")).isZero();
    assertThat(notices.list(owner, 0))
        .filteredOn(r -> "WEEKLY_SUMMARY".equals(r.get("kind")))
        .singleElement()
        .satisfies(r -> assertThat((String) r.get("destination")).contains("summaryWeek="));
  }

  @Test
  void weeklyOptOutAndInvalidPeriodsAreHandled() {
    db.update(
        "update business_account set created_at=now()-interval '20 days' where id=?", business);
    db.update("update product set stock_quantity=2 where id=?", product.getId());
    attention.update(owner, true, false, 0);
    generate(today);
    assertThat(count(ownerId, "WEEKLY")).isZero();
    assertThatThrownBy(() -> attention.weekly(owner, business, today.plusWeeks(1)))
        .isInstanceOf(ResponseStatusException.class);
  }
}
