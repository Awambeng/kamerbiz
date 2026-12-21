package cm.kamerbiz.agents;

import static org.assertj.core.api.Assertions.*;

import cm.kamerbiz.business.BusinessService;
import cm.kamerbiz.catalog.*;
import cm.kamerbiz.identity.NotificationController;
import cm.kamerbiz.orders.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
class SettlementIntegrationTest {
  @Autowired SettlementController settlement;
  @Autowired AgentNetworkService agents;
  @Autowired CommissionService ledger;
  @Autowired BusinessService businesses;
  @Autowired ProductRepository products;
  @Autowired ShopSaleController sales;
  @Autowired OrderRefundService refunds;
  @Autowired OrderService orders;
  @Autowired PaymentService payments;
  @Autowired NotificationController notifications;
  @Autowired JdbcTemplate db;
  Jwt owner, agent, other;
  UUID business, agentId;
  Product product;
  String code, slug;

  Jwt user() {
    return Jwt.withTokenValue("synthetic")
        .header("alg", "none")
        .issuer("https://settlement.test/identity")
        .subject(UUID.randomUUID().toString())
        .build();
  }

  LocalDate today() {
    return LocalDate.now(ZoneId.of("Africa/Douala"));
  }

  @BeforeEach
  void fixture() {
    owner = user();
    agent = user();
    other = user();
    var shop =
        businesses.create(owner, new BusinessService.CreateBusinessRequest("Settlement test"));
    business = shop.id();
    slug = shop.slug();
    product =
        products.saveAndFlush(
            new Product(
                business,
                "PAY",
                "Settlement product",
                null,
                null,
                new BigDecimal("1000"),
                20,
                null));
    agents.enroll(agent, new AgentNetworkService.ProfileUpdate("600000001", "Agent"));
    agents.enroll(other, new AgentNetworkService.ProfileUpdate("600000002", "Other agent"));
    code = agents.profile(agent).salesCode();
    agentId =
        db.queryForObject(
            "select id from user_account where identity_subject=?", UUID.class, agent.getSubject());
    agents.configure(
        owner,
        business,
        product.getId(),
        new AgentNetworkService.Terms(true, "FIXED", new BigDecimal("100"), ""));
  }

  ShopSaleController.Receipt sale() {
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
    return sales.record(
        owner,
        business,
        new ShopSaleController.RecordRequest(input, UUID.randomUUID(), quote.quoteKey(), true));
  }

  CommissionService.Commission commission(UUID order) {
    return ledger.agentCommissions(agent, 0).stream()
        .filter(c ->
            c.orderReference()
                .equals(
                    db.queryForObject(
                        "select reference from customer_order where id=?", String.class, order)))
        .findFirst()
        .orElseThrow();
  }

  CommissionService.Payout payout(UUID commission) {
    return ledger.recordPayout(
        owner,
        business,
        new CommissionService.PayoutRequest(
            agentId,
            List.of(commission),
            new BigDecimal("100"),
            "CASH",
            UUID.randomUUID().toString(),
            today(),
            UUID.randomUUID()));
  }

  SettlementController.Schedule set(String mode, int weekday, int monthday) {
    int revision = settlement.settings(owner, business).revision();
    return settlement.update(
        owner,
        business,
        new SettlementController.ScheduleRequest(mode, weekday, monthday, revision));
  }

  void conflict(Runnable fn) {
    assertThatThrownBy(fn::run)
        .isInstanceOfSatisfying(
            ResponseStatusException.class,
            e -> assertThat(e.getStatusCode().value()).isEqualTo(409));
  }

  LocalDate date(String mode, int week, int month, String from) {
    return db.queryForObject(
        "select next_settlement_date(?,?,?,?::date)", LocalDate.class, mode, week, month, from);
  }

  @Test
  void calendarIncludesScheduledDayAndClampsShortMonthsAndLeapYears() {
    assertThat(date("ON_REQUEST", 5, 1, "2026-12-18")).isNull();
    assertThat(date("DAILY", 5, 1, "2026-12-31")).isEqualTo(LocalDate.of(2026, 12, 31));
    assertThat(date("WEEKLY", 5, 1, "2026-12-18")).isEqualTo(LocalDate.of(2026, 12, 18));
    assertThat(date("WEEKLY", 5, 1, "2026-12-19")).isEqualTo(LocalDate.of(2026, 12, 25));
    assertThat(date("MONTHLY", 5, 31, "2027-02-01")).isEqualTo(LocalDate.of(2027, 2, 28));
    assertThat(date("MONTHLY", 5, 31, "2028-02-29")).isEqualTo(LocalDate.of(2028, 2, 29));
    assertThat(date("MONTHLY", 5, 15, "2026-12-16")).isEqualTo(LocalDate.of(2027, 1, 15));
    assertThat(date("MONTHLY", 5, 31, "2027-04-30")).isEqualTo(LocalDate.of(2027, 4, 30));
  }

  @Test
  void enablingScheduleDatesLegacyPayablesWithoutPostponingPromisedDates() {
    var first = commission(sale().orderId());
    assertThat(first.dueOn()).isNull();
    assertThat(settlement.settings(owner, business).mode()).isEqualTo("ON_REQUEST");
    set("DAILY", 5, 1);
    assertThat(ledger.agentCommissions(agent, 0).getFirst().dueOn()).isEqualTo(today());
    set("MONTHLY", 5, 31);
    assertThat(ledger.agentCommissions(agent, 0).getFirst().dueOn()).isEqualTo(today());
    set("ON_REQUEST", 5, 31);
    assertThat(ledger.agentCommissions(agent, 0).getFirst().dueOn()).isEqualTo(today());
    assertThat(commission(sale().orderId()).dueOn()).isNull();
    conflict(() ->
        settlement.update(
            owner, business, new SettlementController.ScheduleRequest("DAILY", 5, 1, 0)));
    assertThat(
            db.queryForObject(
                "select count(*) from platform_audit where target_id=? and action='SETTLEMENT_SCHEDULE'",
                Integer.class,
                business))
        .isEqualTo(3);
  }

  @Test
  void onlyUnpaidPastDatesAreOverdueAndPartialBalancePayoutLeavesOtherDebt() {
    var old = commission(sale().orderId());
    var current = commission(sale().orderId());
    db.update("update agent_commission set due_on=? where id=?", today().minusDays(1), old.id());
    db.update("update agent_commission set due_on=? where id=?", today(), current.id());
    var balance = ledger.vendorBalances(owner, business, 0).getFirst();
    assertThat(balance.overdue()).isEqualTo("100");
    assertThat(balance.payable()).isEqualByComparingTo("200");
    assertThat(balance.dueOn()).isEqualTo(today().minusDays(1));
    assertThat(settlement.balances(agent, 0).getFirst().get("overdue")).isEqualTo("100");
    assertThat(ledger.payableBatch(owner, business, agentId).getFirst().id()).isEqualTo(old.id());
    assertThat(
            ledger.agentCommissions(agent, 0).stream()
                .filter(c -> c.id().equals(current.id()))
                .findFirst()
                .orElseThrow()
                .overdue())
        .isFalse();
    payout(old.id());
    assertThat(ledger.vendorBalances(owner, business, 0).getFirst().overdue()).isEqualTo("0");
    assertThat(ledger.vendorBalances(owner, business, 0).getFirst().payable())
        .isEqualByComparingTo("100");
    assertThat(ledger.vendorBalances(owner, business, 0).getFirst().dueOn()).isEqualTo(today());
  }

  @Test
  void scheduledOnlineCommissionIsDatedOnlyAfterPaymentAndCompletedFulfilment() {
    set("DAILY", 5, 1);
    var method = payments.saveMethod(owner, business, "MTN_MOMO", "Shop", "677000009", true);
    String link = agents.link(agent, product.getId()).url();
    var visit = agents.visit(link.substring(link.lastIndexOf('/') + 1), null);
    var order =
        orders.create(
            slug,
            new OrderService.CreateOrderRequest(
                "Buyer",
                "677000009",
                "PICKUP",
                null,
                null,
                List.of(new OrderService.OrderLine(product.getId(), 1)),
                null,
                method.id(),
                null),
            visit.browserToken());
    UUID id =
        db.queryForObject(
            "select id from customer_order where reference=?", UUID.class, order.reference());
    assertThat(commission(id).dueOn()).isNull();
    db.update(
        "update customer_order set payment_status='VERIFIED',order_status='ACCEPTED',fulfilment_status='PREPARING' where id=?",
        id);
    orders.fulfil(owner, business, id, "READY_FOR_PICKUP");
    orders.fulfil(owner, business, id, "COMPLETED");
    assertThat(commission(id).dueOn()).isEqualTo(today());
    assertThat(
            db.queryForObject(
                "select payable_at is not null from agent_commission where order_id=?",
                Boolean.class,
                id))
        .isTrue();
  }

  @Test
  void confirmationIsSeparateIdempotentAndOwnerNotificationLinksToReceipt() {
    var c = commission(sale().orderId());
    var p = payout(c.id());
    assertThat(p.receiptStatus()).isEqualTo("RECORDED");
    var request = new SettlementController.Response(UUID.randomUUID(), 0, "CONFIRMED", "");
    settlement.respond(agent, p.id(), request);
    settlement.respond(agent, p.id(), request);
    var saved = ledger.agentPayouts(agent, 0, p.id()).getFirst();
    assertThat(saved.receiptStatus()).isEqualTo("CONFIRMED");
    assertThat(saved.receiptRevision()).isEqualTo(1);
    assertThat(saved.amount()).isEqualByComparingTo(p.amount());
    assertThat(saved.paidOn()).isEqualTo(p.paidOn());
    assertThat(ledger.agentCommissions(agent, 0).getFirst().status()).isEqualTo("PAID");
    assertThat(settlement.agentHistory(agent, p.id(), 0)).hasSize(1);
    assertThat(
            notifications.list(owner, 0).stream()
                .filter(n -> n.get("kind").equals("PAYOUT_CONFIRMED")))
        .singleElement()
        .satisfies(n ->
            assertThat(n.get("destination"))
                .isEqualTo(
                    "/workspace/commissions?business="
                        + business
                        + "&ledger=payouts&focus="
                        + p.id()));
    conflict(() ->
        settlement.respond(
            agent,
            p.id(),
            new SettlementController.Response(request.requestKey(), 0, "DISPUTED", "No payment")));
    conflict(() ->
        settlement.respond(
            agent,
            p.id(),
            new SettlementController.Response(UUID.randomUUID(), 0, "DISPUTED", "Stale")));
  }

  @Test
  void receiptDisputeAndLaterConfirmationNeverEraseTransferOrResolveCommissionDisputes() {
    set("DAILY", 5, 1);
    var sale = sale();
    var c = commission(sale.orderId());
    var p = payout(c.id());
    settlement.respond(
        agent, p.id(), new SettlementController.Response(UUID.randomUUID(), 0, "CONFIRMED", ""));
    String longReason = "R".repeat(500);
    settlement.respond(
        agent,
        p.id(),
        new SettlementController.Response(UUID.randomUUID(), 1, "DISPUTED", longReason));
    assertThat(ledger.agentCommissions(agent, 0).getFirst().status()).isEqualTo("DISPUTED");
    assertThat(settlement.ownerHistory(owner, business, p.id(), 0).getFirst().reason())
        .isEqualTo(longReason);
    assertThat(ledger.agentHistory(agent, c.id(), 0).getFirst().reason()).isEqualTo(longReason);
    settlement.respond(
        agent, p.id(), new SettlementController.Response(UUID.randomUUID(), 2, "CONFIRMED", ""));
    assertThat(ledger.agentCommissions(agent, 0).getFirst().status()).isEqualTo("DISPUTED");
    assertThat(ledger.agentPayouts(agent, 0, p.id()).getFirst().amount())
        .isEqualByComparingTo("100");
    assertThat(ledger.agentPayouts(agent, 0, p.id()).getFirst().receiptStatus())
        .isEqualTo("CONFIRMED");
    assertThat(ledger.agentCommissions(agent, 0).getFirst().dueOn()).isEqualTo(c.dueOn());
    assertThat(settlement.agentHistory(agent, p.id(), 0)).hasSize(3);
    settlement.respond(
        agent,
        p.id(),
        new SettlementController.Response(
            UUID.randomUUID(), 3, "DISPUTED", "New reconciliation evidence"));
    assertThat(ledger.agentHistory(agent, c.id(), 0).getFirst().reason())
        .isEqualTo("New reconciliation evidence");
    assertThat(ledger.agentHistory(agent, c.id(), 0).getFirst().priorStatus())
        .isEqualTo("DISPUTED");
  }

  @Test
  void refundReversalBeforeReceiptProblemKeepsActualPriorFinancialState() {
    var sale = sale();
    var c = commission(sale.orderId());
    var p = payout(c.id());
    UUID item =
        db.queryForObject(
            "select id from customer_order_item where order_id=?", UUID.class, sale.orderId());
    refunds.record(
        owner,
        business,
        sale.orderId(),
        new OrderRefundService.RefundRequest(
            UUID.randomUUID(), item, new BigDecimal("1000"), 1, "RETURN", "Returned"));
    assertThat(ledger.agentCommissions(agent, 0).getFirst().status()).isEqualTo("REVERSED");
    settlement.respond(
        agent,
        p.id(),
        new SettlementController.Response(UUID.randomUUID(), 0, "DISPUTED", "Transfer missing"));
    assertThat(ledger.agentHistory(agent, c.id(), 0).getFirst().priorStatus())
        .isEqualTo("REVERSED");
    assertThat(ledger.agentPayouts(agent, 0, p.id()).getFirst().amount())
        .isEqualByComparingTo("100");
  }

  @Test
  void ownerOnlySettingsAndPayeeOnlyResponsesAndHistoriesAreEnforced() {
    var p = payout(commission(sale().orderId()).id());
    assertThatThrownBy(() ->
            settlement.respond(
                other,
                p.id(),
                new SettlementController.Response(UUID.randomUUID(), 0, "CONFIRMED", "")))
        .isInstanceOf(ResponseStatusException.class);
    assertThatThrownBy(() -> settlement.agentHistory(other, p.id(), 0))
        .isInstanceOf(ResponseStatusException.class);
    assertThatThrownBy(() ->
            settlement.respond(
                owner,
                p.id(),
                new SettlementController.Response(UUID.randomUUID(), 0, "CONFIRMED", "")))
        .isInstanceOf(AccessDeniedException.class);
    db.update("update business_membership set role='MANAGER' where business_id=?", business);
    assertThatThrownBy(() -> settlement.settings(owner, business))
        .isInstanceOf(AccessDeniedException.class);
    assertThatThrownBy(() -> settlement.ownerHistory(owner, business, p.id(), 0))
        .isInstanceOf(AccessDeniedException.class);
    db.update("update business_membership set role='STAFF' where business_id=?", business);
    assertThatThrownBy(() ->
            settlement.update(
                owner, business, new SettlementController.ScheduleRequest("DAILY", 5, 1, 0)))
        .isInstanceOf(AccessDeniedException.class);
    assertThatThrownBy(() ->
            settlement.respond(
                agent,
                p.id(),
                new SettlementController.Response(UUID.randomUUID(), 0, "DISPUTED", "  ")))
        .isInstanceOf(ResponseStatusException.class);
  }

  @Test
  void concurrentDuplicateResponsesRecordOneEvent() throws Exception {
    var p = payout(commission(sale().orderId()).id());
    var request = new SettlementController.Response(UUID.randomUUID(), 0, "CONFIRMED", "");
    var barrier = new CyclicBarrier(2);
    try (var executor = Executors.newFixedThreadPool(2)) {
      Callable<Boolean> task =
          () -> {
            barrier.await(10, TimeUnit.SECONDS);
            settlement.respond(agent, p.id(), request);
            return true;
          };
      var first = executor.submit(task);
      var second = executor.submit(task);
      assertThat(first.get(30, TimeUnit.SECONDS)).isTrue();
      assertThat(second.get(30, TimeUnit.SECONDS)).isTrue();
    }
    assertThat(settlement.agentHistory(agent, p.id(), 0)).hasSize(1);
  }

  @Test
  void conflictingConcurrentResponsesRequireFreshReceiptVersion() throws Exception {
    var p = payout(commission(sale().orderId()).id());
    var barrier = new CyclicBarrier(2);
    try (var executor = Executors.newFixedThreadPool(2)) {
      Callable<Boolean> confirm = () -> responseAfter(barrier, p.id(), "CONFIRMED", "");
      Callable<Boolean> dispute = () -> responseAfter(barrier, p.id(), "DISPUTED", "No transfer");
      var first = executor.submit(confirm);
      var second = executor.submit(dispute);
      assertThat(List.of(first.get(30, TimeUnit.SECONDS), second.get(30, TimeUnit.SECONDS)))
          .containsExactlyInAnyOrder(true, false);
    }
    assertThat(settlement.agentHistory(agent, p.id(), 0)).hasSize(1);
  }

  boolean responseAfter(CyclicBarrier barrier, UUID payout, String decision, String reason)
      throws Exception {
    barrier.await(10, TimeUnit.SECONDS);
    try {
      settlement.respond(
          agent, payout, new SettlementController.Response(UUID.randomUUID(), 0, decision, reason));
      return true;
    } catch (ResponseStatusException exception) {
      assertThat(exception.getStatusCode().value()).isEqualTo(409);
      return false;
    }
  }
}
