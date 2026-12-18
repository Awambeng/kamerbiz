package cm.kamerbiz.orders;

import static org.assertj.core.api.Assertions.*;

import cm.kamerbiz.agents.AgentNetworkService;
import cm.kamerbiz.agents.CommissionService;
import cm.kamerbiz.business.BusinessService;
import cm.kamerbiz.catalog.Product;
import cm.kamerbiz.catalog.ProductRepository;
import jakarta.validation.ConstraintViolationException;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
class ShopSaleIntegrationTest {
  @Autowired ShopSaleController sales;
  @Autowired BusinessService businesses;
  @Autowired ProductRepository products;
  @Autowired AgentNetworkService network;
  @Autowired CommissionService commissions;
  @Autowired OrderService orders;
  @Autowired OrderRefundService refunds;
  @Autowired VendorSalesReport reports;
  @Autowired OrderHistoryController history;
  @Autowired PaymentService payments;
  @Autowired JdbcTemplate db;
  Jwt owner;
  UUID business;
  String slug;
  Product product;

  Jwt user(String name) {
    return Jwt.withTokenValue("synthetic")
        .header("alg", "none")
        .issuer("https://shop-sale.test/identity")
        .subject(UUID.randomUUID().toString())
        .claim("name", name)
        .build();
  }

  @BeforeEach
  void fixture() {
    owner = user("Shop Owner");
    var shop =
        businesses.create(owner, new BusinessService.CreateBusinessRequest("Physical sales test"));
    business = shop.id();
    slug = shop.slug();
    product =
        products.saveAndFlush(
            new Product(
                business,
                "SHOP-ITEM",
                "Shop item",
                null,
                "Clothing",
                new BigDecimal("1000"),
                10,
                null));
  }

  ShopSaleController.Input input(String method, String reference, String code, int quantity) {
    return new ShopSaleController.Input(
        List.of(new ShopSaleController.Selection(product.getId(), quantity)),
        method,
        reference,
        "",
        "",
        "",
        code);
  }

  ShopSaleController.RecordRequest request(ShopSaleController.Input input) {
    return new ShopSaleController.RecordRequest(
        input, UUID.randomUUID(), sales.preview(owner, business, input).quoteKey(), true);
  }

  UUID enroll(Jwt agent) {
    network.enroll(agent, new AgentNetworkService.ProfileUpdate("600000001", "Agent Recipient"));
    return db.queryForObject(
        "select id from user_account where identity_subject=?", UUID.class, agent.getSubject());
  }

  String code(Jwt agent) {
    return network.profile(agent).salesCode();
  }

  int stock() {
    return products.findById(product.getId()).orElseThrow().getStockQuantity();
  }

  long count(String table) {
    return db.queryForObject(
        "select count(*) from " + table + " where business_id=?", Long.class, business);
  }

  void conflict(Runnable operation) {
    assertThatThrownBy(operation::run)
        .isInstanceOfSatisfying(
            ResponseStatusException.class,
            e -> assertThat(e.getStatusCode().value()).isEqualTo(409));
  }

  @Test
  void cashSaleIsCompletedAuditedReportedAndExcludedFromAnonymousCustomerCounts() throws Exception {
    var receipt = sales.record(owner, business, request(input("CASH", "", "", 2)));
    assertThat(stock()).isEqualTo(8);
    var order = orders.page(owner, business, 0, receipt.orderId()).entries().getFirst();
    assertThat(order.status()).isEqualTo("COMPLETED");
    assertThat(order.paymentStatus()).isEqualTo("VERIFIED");
    assertThat(order.fulfilmentStatus()).isEqualTo("COMPLETED");
    assertThat(order.channel()).isEqualTo("SHOP");
    assertThat(order.reservedCheckout()).isFalse();
    assertThat(receipt.recordedBy()).isEqualTo("Shop Owner");
    assertThat(receipt.total()).isEqualByComparingTo("2000");
    assertThat(count("vendor_payment_method")).isZero();
    assertThat(count("agent_commission")).isZero();
    assertThat(count("crm_customer")).isZero();
    assertThat(history.vendor(owner, business, receipt.orderId(), 0))
        .extracting(OrderHistoryController.HistoryEntry::kind)
        .containsExactlyInAnyOrder("ORDER", "PAYMENT", "FULFILMENT");
    assertThat(
            db.queryForObject(
                "select count(actor_user_id) from order_status_event where order_id=?",
                Long.class,
                receipt.orderId()))
        .isEqualTo(3);
    assertThat(reports.summary(owner, business, VendorSalesReport.Period.ALL, null).netRevenue())
        .isEqualByComparingTo("2000");
    var csv = new org.springframework.mock.web.MockHttpServletResponse();
    reports.download(
        owner,
        business,
        VendorSalesReport.Period.ALL,
        VendorSalesReport.ExportType.ORDERS,
        null,
        csv);
    assertThat(csv.getContentAsString())
        .contains("Sales channel", receipt.reference(), "Shop", "Completed", "Verified");
    assertThat(sales.get(owner, business, receipt.orderId())).isEqualTo(receipt);
    assertThat(
            orders
                .sharedStatus(
                    UUID.fromString(receipt.statusUrl().substring("/order-status/".length())))
                .status())
        .isEqualTo("COMPLETED");
  }

  @Test
  void replayPreservesReceiptEvenAfterStockChangesAndRejectsChangedRequest() {
    var original = request(input("CASH", "", "", 1));
    var receipt = sales.record(owner, business, original);
    db.update("update product set price=1200,stock_quantity=0 where id=?", product.getId());
    assertThat(sales.record(owner, business, original)).isEqualTo(receipt);
    assertThat(count("customer_order")).isEqualTo(1);
    var changed =
        new ShopSaleController.RecordRequest(
            input("CASH", "changed", "", 1), original.requestKey(), original.quoteKey(), true);
    conflict(() -> sales.record(owner, business, changed));
    assertThat(stock()).isZero();
  }

  @Test
  void mobileMoneyRequiresReferenceAndDuplicatePhysicalReferencesRollBackEverything() {
    assertThatThrownBy(() -> sales.preview(owner, business, input("MTN_MOMO", "  ", "", 1)))
        .isInstanceOf(ResponseStatusException.class);
    var first = request(input("MTN_MOMO", "TX-SHOP", "", 1));
    sales.record(owner, business, first);
    var duplicate = request(input("MTN_MOMO", "tx-shop", "", 1));
    conflict(() -> sales.record(owner, business, duplicate));
    assertThat(stock()).isEqualTo(9);
    assertThat(count("customer_order")).isEqualTo(1);
    assertThat(count("shop_sale")).isEqualTo(1);
    sales.record(owner, business, request(input("ORANGE_MONEY", "TX-SHOP", "", 1)));
    assertThat(stock()).isEqualTo(8);
  }

  @Test
  void pricesAvailabilityAndTermsAreRecheckedBeforeCommit() {
    var stalePrice = request(input("CASH", "", "", 1));
    db.update("update product set price=2000 where id=?", product.getId());
    conflict(() -> sales.record(owner, business, stalePrice));
    assertThat(stock()).isEqualTo(10);
    var staleStock = request(input("CASH", "", "", 2));
    db.update("update product set stock_quantity=1 where id=?", product.getId());
    conflict(() -> sales.record(owner, business, staleStock));
    db.update("update product set stock_quantity=10,moderated=true where id=?", product.getId());
    assertThat(sales.products(owner, business, "", 0).entries()).isEmpty();
    assertThatThrownBy(() -> sales.preview(owner, business, input("CASH", "", "", 1)))
        .isInstanceOf(ResponseStatusException.class);
    assertThat(count("customer_order")).isZero();
  }

  @Test
  void mixedBasketSnapshotsCurrentCommissionAndUsesSharedRefundAndPayoutRules() {
    Jwt agent = user("Agent First");
    enroll(agent);
    network.configure(
        owner,
        business,
        product.getId(),
        new AgentNetworkService.Terms(true, "PERCENT", new BigDecimal("12.50"), "Shop terms"));
    Product other =
        products.saveAndFlush(
            new Product(
                business,
                "NO-COMMISSION",
                "Other item",
                null,
                null,
                new BigDecimal("500"),
                10,
                null));
    var sale =
        new ShopSaleController.Input(
            List.of(
                new ShopSaleController.Selection(product.getId(), 2),
                new ShopSaleController.Selection(other.getId(), 1)),
            "CASH",
            "",
            "Customer",
            "677000009",
            "",
            code(agent).toLowerCase());
    var quote = sales.preview(owner, business, sale);
    assertThat(quote.commission()).isEqualByComparingTo("250");
    assertThat(quote.lines())
        .filteredOn(line -> line.productId().equals(other.getId()))
        .allSatisfy(line -> assertThat(line.kind()).isNull());
    var receipt =
        sales.record(
            owner,
            business,
            new ShopSaleController.RecordRequest(sale, UUID.randomUUID(), quote.quoteKey(), true));
    assertThat(receipt.commission()).isEqualByComparingTo("250");
    assertThat(commissions.metrics(agent).payable()).isEqualByComparingTo("250");
    assertThat(commissions.metrics(agent).clicks()).isZero();
    assertThat(commissions.metrics(agent).convertedClicks()).isZero();
    assertThat(count("crm_customer")).isEqualTo(1);
    assertThat(
            db.queryForObject(
                "select opted_in from crm_customer where business_id=?", Boolean.class, business))
        .isFalse();
    network.configure(
        owner,
        business,
        product.getId(),
        new AgentNetworkService.Terms(true, "FIXED", new BigDecimal("500"), "New terms"));
    assertThat(sales.get(owner, business, receipt.orderId()).commission())
        .isEqualByComparingTo("250");
    UUID item =
        db.queryForObject(
            "select id from customer_order_item where order_id=? and product_id=?",
            UUID.class,
            receipt.orderId(),
            product.getId());
    refunds.record(
        owner,
        business,
        receipt.orderId(),
        new OrderRefundService.RefundRequest(
            UUID.randomUUID(), item, new BigDecimal("1000"), 1, "SHOP-RETURN", "Returned one"));
    assertThat(stock()).isEqualTo(9);
    assertThat(commissions.metrics(agent).payable()).isEqualByComparingTo("125");
    assertThat(reports.summary(owner, business, VendorSalesReport.Period.ALL, null).netRevenue())
        .isEqualByComparingTo("1500");
    var entries = commissions.payableBatch(owner, business, enrolledId(agent));
    assertThat(entries).hasSize(1);
    commissions.recordPayout(
        owner,
        business,
        new CommissionService.PayoutRequest(
            enrolledId(agent),
            List.of(entries.getFirst().id()),
            new BigDecimal("125"),
            "CASH",
            "SHOP-PAYOUT",
            java.time.LocalDate.now(java.time.ZoneId.of("Africa/Douala")),
            UUID.randomUUID()));
    assertThat(commissions.metrics(agent).paid()).isEqualByComparingTo("125");
    assertThat(sales.get(owner, business, receipt.orderId()).commission())
        .isEqualByComparingTo("250");
  }

  UUID enrolledId(Jwt agent) {
    return db.queryForObject(
        "select id from user_account where identity_subject=?", UUID.class, agent.getSubject());
  }

  @Test
  void invalidPausedSuspendedAssociatedAndKnownSelfAgentsDoNotEarn() {
    Jwt agent = user("Agent First");
    UUID id = enroll(agent);
    String code = code(agent);
    assertThatThrownBy(() -> sales.preview(owner, business, input("CASH", "", "NO-SUCH-CODE", 1)))
        .isInstanceOf(ResponseStatusException.class);
    assertThatThrownBy(() -> sales.preview(owner, business, input("CASH", "", code, 1)))
        .isInstanceOf(ResponseStatusException.class);
    network.configure(
        owner,
        business,
        product.getId(),
        new AgentNetworkService.Terms(true, "FIXED", new BigDecimal("100"), ""));
    var self =
        new ShopSaleController.Input(
            input("CASH", "", code, 1).items(), "CASH", "", "Agent", "+237600000001", "", code);
    assertThatThrownBy(() -> sales.preview(owner, business, self))
        .isInstanceOf(ResponseStatusException.class);
    var beforePause = request(input("CASH", "", code, 1));
    network.configure(
        owner,
        business,
        product.getId(),
        new AgentNetworkService.Terms(false, "FIXED", new BigDecimal("100"), ""));
    assertThatThrownBy(() -> sales.record(owner, business, beforePause))
        .isInstanceOf(ResponseStatusException.class);
    network.configure(
        owner,
        business,
        product.getId(),
        new AgentNetworkService.Terms(true, "FIXED", new BigDecimal("100"), ""));
    var beforeChange = request(input("CASH", "", code, 1));
    network.configure(
        owner,
        business,
        product.getId(),
        new AgentNetworkService.Terms(true, "FIXED", new BigDecimal("200"), "changed"));
    conflict(() -> sales.record(owner, business, beforeChange));
    db.update("update user_account set status='SUSPENDED' where id=?", id);
    assertThatThrownBy(() -> sales.preview(owner, business, input("CASH", "", code, 1)))
        .isInstanceOf(ResponseStatusException.class);
    db.update("update user_account set status='ACTIVE' where id=?", id);
    db.update(
        "insert into business_membership(id,business_id,user_id,role) values(?,?,?,'STAFF')",
        UUID.randomUUID(),
        business,
        id);
    assertThatThrownBy(() -> sales.preview(owner, business, input("CASH", "", code, 1)))
        .isInstanceOf(ResponseStatusException.class);
    assertThat(stock()).isEqualTo(10);
    assertThat(count("agent_commission")).isZero();
  }

  @Test
  void rolesAndOtherShopProductsAreEnforced() {
    Jwt outsider = user("Other owner");
    var other =
        businesses.create(outsider, new BusinessService.CreateBusinessRequest("Other shop"));
    assertThatThrownBy(() -> sales.preview(outsider, business, input("CASH", "", "", 1)))
        .isInstanceOf(AccessDeniedException.class);
    assertThatThrownBy(() -> sales.preview(outsider, other.id(), input("CASH", "", "", 1)))
        .isInstanceOf(ResponseStatusException.class);
    db.update("update business_membership set role='STAFF' where business_id=?", business);
    assertThatThrownBy(() -> sales.products(owner, business, "", 0))
        .isInstanceOf(AccessDeniedException.class);
    assertThatThrownBy(() -> sales.preview(owner, business, input("CASH", "", "", 1)))
        .isInstanceOf(AccessDeniedException.class);
    db.update("update business_membership set role='MANAGER' where business_id=?", business);
    var receipt = sales.record(owner, business, request(input("CASH", "", "", 1)));
    assertThatThrownBy(() -> sales.get(outsider, business, receipt.orderId()))
        .isInstanceOf(AccessDeniedException.class);
    assertThatThrownBy(() ->
            refunds.record(
                owner,
                business,
                receipt.orderId(),
                new OrderRefundService.RefundRequest(
                    UUID.randomUUID(), null, BigDecimal.ONE, 0, "NO-GRANT", "No permission")))
        .isInstanceOf(AccessDeniedException.class);
    db.update("update business_membership set role='STAFF' where business_id=?", business);
    assertThat(sales.get(owner, business, receipt.orderId()).reference())
        .isEqualTo(receipt.reference());
  }

  @Test
  void malformedBasketsAndUnconfirmedPaymentCannotSave() {
    assertThatThrownBy(() -> sales.preview(owner, business, input("CASH", "", "", 0)))
        .isInstanceOf(ConstraintViolationException.class);
    assertThatThrownBy(() -> sales.preview(owner, business, input("CASH", "", "", 101)))
        .isInstanceOf(ConstraintViolationException.class);
    var duplicate =
        new ShopSaleController.Input(
            List.of(
                new ShopSaleController.Selection(product.getId(), 1),
                new ShopSaleController.Selection(product.getId(), 1)),
            "CASH",
            "",
            "",
            "",
            "",
            "");
    assertThatThrownBy(() -> sales.preview(owner, business, duplicate))
        .isInstanceOf(ResponseStatusException.class);
    var valid = request(input("CASH", "", "", 1));
    assertThatThrownBy(() ->
            sales.record(
                owner,
                business,
                new ShopSaleController.RecordRequest(
                    valid.sale(), valid.requestKey(), valid.quoteKey(), false)))
        .isInstanceOf(ConstraintViolationException.class);
    assertThat(stock()).isEqualTo(10);
    assertThat(count("customer_order")).isZero();
  }

  @Test
  void exactDecimalTotalsAreStringsOnTheWireAndCommissionRoundingMatchesOnlineRules() {
    Jwt agent = user("Decimal Agent");
    enroll(agent);
    db.update("update product set price=250.25 where id=?", product.getId());
    network.configure(
        owner,
        business,
        product.getId(),
        new AgentNetworkService.Terms(true, "PERCENT", new BigDecimal("12.50"), ""));
    var sale = input("CASH", "", code(agent), 3);
    var quote = sales.preview(owner, business, sale);
    assertThat(quote.total()).isEqualByComparingTo("750.75");
    assertThat(quote.commission()).isEqualByComparingTo("94");
    var json = new tools.jackson.databind.ObjectMapper().valueToTree(quote);
    assertThat(json.get("total").isString()).isTrue();
    assertThat(json.get("total").asText()).isEqualTo("750.75");
    var receipt =
        sales.record(
            owner,
            business,
            new ShopSaleController.RecordRequest(sale, UUID.randomUUID(), quote.quoteKey(), true));
    assertThat(receipt.total()).isEqualByComparingTo("750.75");
    String before = code(agent);
    network.enroll(agent, new AgentNetworkService.ProfileUpdate("600000003", "Changed recipient"));
    assertThat(code(agent)).isEqualTo(before);
  }

  @Test
  void cashStockOnlyReturnAndFullRefundPreserveOriginalReceipt() {
    var request = request(input("CASH", "", "", 2));
    var receipt = sales.record(owner, business, request);
    UUID item =
        db.queryForObject(
            "select id from customer_order_item where order_id=?", UUID.class, receipt.orderId());
    refunds.record(
        owner,
        business,
        receipt.orderId(),
        new OrderRefundService.RefundRequest(
            UUID.randomUUID(), item, BigDecimal.ZERO, 1, "RETURN-ONLY", "Returned one item"));
    assertThat(stock()).isEqualTo(9);
    refunds.record(
        owner,
        business,
        receipt.orderId(),
        new OrderRefundService.RefundRequest(
            UUID.randomUUID(), item, new BigDecimal("2000"), 1, "FULL-REFUND", "Full refund"));
    assertThat(stock()).isEqualTo(10);
    assertThat(reports.summary(owner, business, VendorSalesReport.Period.ALL, null).netRevenue())
        .isEqualByComparingTo("0");
    assertThat(sales.record(owner, business, request)).isEqualTo(receipt);
  }

  @Test
  void concurrentSameKeySavesOneSale() throws Exception {
    var request = request(input("CASH", "", "", 1));
    var barrier = new CyclicBarrier(2);
    try (var executor = Executors.newFixedThreadPool(2)) {
      Callable<ShopSaleController.Receipt> operation =
          () -> {
            barrier.await(10, TimeUnit.SECONDS);
            return sales.record(owner, business, request);
          };
      var first = executor.submit(operation);
      var second = executor.submit(operation);
      assertThat(first.get(30, TimeUnit.SECONDS)).isEqualTo(second.get(30, TimeUnit.SECONDS));
    }
    assertThat(stock()).isEqualTo(9);
    assertThat(count("shop_sale")).isEqualTo(1);
  }

  @Test
  void concurrentShopSaleAndOnlineCheckoutCannotTakeSameFinalUnit() throws Exception {
    db.update("update product set stock_quantity=1 where id=?", product.getId());
    var request = request(input("CASH", "", "", 1));
    payments.saveMethod(owner, business, "MTN_MOMO", "Shop Owner", "677000009", true);
    var online =
        new OrderService.CreateOrderRequest(
            "Online customer",
            "677000009",
            "PICKUP",
            null,
            null,
            List.of(new OrderService.OrderLine(product.getId(), 1)),
            null,
            null,
            new BigDecimal("1000"));
    var barrier = new CyclicBarrier(2);
    try (var executor = Executors.newFixedThreadPool(2)) {
      Callable<Boolean> physical =
          () -> {
            barrier.await(10, TimeUnit.SECONDS);
            try {
              sales.record(owner, business, request);
              return true;
            } catch (ResponseStatusException e) {
              return false;
            }
          };
      Callable<Boolean> web =
          () -> {
            barrier.await(10, TimeUnit.SECONDS);
            try {
              orders.create(slug, online);
              return true;
            } catch (ResponseStatusException e) {
              return false;
            }
          };
      var first = executor.submit(physical);
      var second = executor.submit(web);
      assertThat(List.of(first.get(30, TimeUnit.SECONDS), second.get(30, TimeUnit.SECONDS)))
          .containsExactlyInAnyOrder(true, false);
    }
    assertThat(stock()).isZero();
    assertThat(count("customer_order")).isEqualTo(1);
  }
}
