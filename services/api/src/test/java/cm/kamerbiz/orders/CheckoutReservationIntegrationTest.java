package cm.kamerbiz.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import cm.kamerbiz.business.BusinessService;
import cm.kamerbiz.catalog.Product;
import cm.kamerbiz.catalog.ProductRepository;
import cm.kamerbiz.catalog.ProductService;
import cm.kamerbiz.identity.NotificationController;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
class CheckoutReservationIntegrationTest {
  @Autowired private BusinessService businesses;
  @Autowired private ProductRepository products;
  @Autowired private ProductService catalogue;
  @Autowired private OrderService orders;
  @Autowired private PaymentService payments;
  @Autowired private OrderRefundService refunds;
  @Autowired private VendorSalesReport report;
  @Autowired private OrderHistoryController history;
  @Autowired private NotificationController notifications;
  @Autowired private JdbcTemplate jdbc;

  @org.springframework.test.context.bean.override.mockito.MockitoBean
  private software.amazon.awssdk.services.s3.S3Client storage;

  private BusinessService.BusinessResponse business;
  private Product product;
  private PaymentService.PaymentMethodView method;
  private Jwt vendor;
  private UUID notificationStaff;

  @BeforeEach
  void setUp() {
    String subject = UUID.randomUUID().toString();
    vendor =
        Jwt.withTokenValue("test-checkout-token")
            .header("alg", "none")
            .issuer("http://localhost:8081/realms/kamerbiz")
            .subject(subject)
            .build();
    business =
        businesses.create(vendor, new BusinessService.CreateBusinessRequest("Checkout " + subject));
    product =
        products.saveAndFlush(
            new Product(
                business.id(),
                "MIDI-DRESS",
                "Midi dress",
                null,
                "Clothing",
                new BigDecimal("25000"),
                1,
                null));
    method =
        payments.saveMethod(
            vendor, business.id(), "MTN_MOMO", "Original recipient", "000000000", true);
  }

  @Test
  void paymentReviewNotifiesFulfilmentStaffOnceWithoutEchoingRoutineActions() {
    UUID staff = UUID.randomUUID();
    notificationStaff = staff;
    jdbc.update(
        "insert into user_account(id,identity_issuer,identity_subject,created_at,updated_at) values(?,?,?,now(),now())",
        staff,
        "http://localhost/test",
        UUID.randomUUID().toString());
    jdbc.update(
        "insert into business_membership(id,business_id,user_id,role) values(?,?,?,'STAFF')",
        UUID.randomUUID(),
        business.id(),
        staff);
    var placed = orders.create(business.slug(), request("c".repeat(64)));
    var submitted = payments.submit(placed.trackingUrl().substring(7), method.id(), receipt());
    products.flush();
    assertThat(
            jdbc.queryForList(
                "select kind from account_notification where user_id=? and reference=?",
                String.class,
                staff,
                placed.reference()))
        .isEmpty();
    payments.review(vendor, business.id(), submitted.id(), "VERIFIED", null);
    var order = orders.list(vendor, business.id()).getFirst();
    orders.fulfil(vendor, business.id(), order.id(), "READY_FOR_PICKUP");
    orders.fulfil(vendor, business.id(), order.id(), "COMPLETED");
    products.flush();
    assertThat(
            jdbc.queryForList(
                "select kind from account_notification where user_id=? and reference=?",
                String.class,
                staff,
                placed.reference()))
        .containsExactly("ORDER_READY");
    assertThat(notifications.list(vendor, 0))
        .filteredOn(row -> placed.reference().equals(row.get("reference")))
        .extracting(row -> row.get("kind"))
        .containsExactly("PAYMENT_SUBMITTED");
  }

  @Test
  void privateReceiptAppearsOnlyAfterPaymentSubmission() {
    var placed = orders.create(business.slug(), request("a".repeat(64)));
    String token = placed.trackingUrl().substring(7);
    assertThatThrownBy(() -> orders.receipt(token)).isInstanceOf(ResponseStatusException.class);
    payments.submit(token, method.id(), receipt());
    var document = orders.receipt(token);
    assertThat(document.storeSlug()).isEqualTo(business.slug());
    assertThat(document.total()).isEqualByComparingTo("25000");
    assertThat(document.items())
        .singleElement()
        .satisfies(item -> assertThat(item.quantity()).isEqualTo(1));
    assertThatThrownBy(() -> orders.receipt("b".repeat(64)))
        .isInstanceOf(ResponseStatusException.class);
  }

  @Test
  void newOrdersExcludeNetworkChargesAndExistingSnapshotsRemainUnchanged() {
    jdbc.update("UPDATE product SET stock_quantity=3 WHERE id=?", product.getId());
    payments.saveMethod(
        vendor, business.id(), "MTN_MOMO", "Recipient", "000000000", true, new BigDecimal("300"));
    assertThat(payments.publicMethods(business.slug()).getFirst().withdrawalFee())
        .isEqualByComparingTo("0");
    var placed = orders.create(business.slug(), request(null));
    assertThat(placed.total()).isEqualByComparingTo("25000");
    assertThat(placed.withdrawalFee()).isEqualByComparingTo("0");
    // Simulate a persisted pre-policy order; changing settings must not rewrite it.
    jdbc.update(
        "UPDATE customer_order SET withdrawal_fee=300,total_amount=25300 WHERE reference=?",
        placed.reference());
    payments.saveMethod(
        vendor, business.id(), "MTN_MOMO", "Recipient", "000000000", true, new BigDecimal("900"));
    assertThat(
            jdbc.queryForObject(
                "SELECT withdrawal_fee FROM customer_order WHERE reference=?",
                BigDecimal.class,
                placed.reference()))
        .isEqualByComparingTo("300");
    assertThat(
            jdbc.queryForObject(
                "SELECT total_amount FROM customer_order WHERE reference=?",
                BigDecimal.class,
                placed.reference()))
        .isEqualByComparingTo("25300");
    var next = orders.create(business.slug(), request(null));
    assertThat(next.total()).isEqualByComparingTo("25000");
    assertThat(next.withdrawalFee()).isEqualByComparingTo("0");
    var withOldCharge =
        new OrderService.CreateOrderRequest(
            "Shopper",
            "000000000",
            "PICKUP",
            null,
            null,
            List.of(new OrderService.OrderLine(product.getId(), 1)),
            null,
            method.id(),
            new BigDecimal("25900"));
    assertThatThrownBy(() -> orders.create(business.slug(), withOldCharge))
        .isInstanceOf(ResponseStatusException.class)
        .hasMessageContaining("TOTAL_CHANGED");
  }

  @Test
  void ownerCanDownloadBothReportsForTheSelectedPeriod() throws Exception {
    var placed = orders.create(business.slug(), request(null));
    var period = VendorSalesReport.Period.MONTH;
    var csv = new org.springframework.mock.web.MockHttpServletResponse();
    report.download(vendor, business.id(), period, VendorSalesReport.ExportType.ORDERS, null, csv);
    assertThat(csv.getContentAsString())
        .contains(placed.reference(), "New", "Unpaid")
        .doesNotContain("000000000", "Fulfilment", "NOT_ARRANGED");
    var empty = new org.springframework.mock.web.MockHttpServletResponse();
    report.download(
        vendor,
        business.id(),
        period,
        VendorSalesReport.ExportType.ORDERS,
        java.time.LocalDate.of(2000, 1, 1),
        empty);
    assertThat(empty.getContentAsString()).doesNotContain(placed.reference());
    jdbc.update("update business_account set name=? where id=?", "=1+1", business.id());
    var summary = new org.springframework.mock.web.MockHttpServletResponse();
    report.download(
        vendor, business.id(), period, VendorSalesReport.ExportType.SUMMARY, null, summary);
    assertThat(summary.getContentAsString())
        .contains("'=1+1", "Dates", "Net sales (XAF)")
        .doesNotContain(
            "Generated at", "exclusive", "9999", "inventory", "Top 10", "Time zone", "Basis");
    jdbc.update("update business_membership set role='MANAGER' where business_id=?", business.id());
    assertThatThrownBy(() ->
            report.download(
                vendor,
                business.id(),
                period,
                VendorSalesReport.ExportType.SUMMARY,
                null,
                new org.springframework.mock.web.MockHttpServletResponse()))
        .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
  }

  @AfterEach
  void cleanUp() {
    if (business == null) return;
    UUID id = business.id();
    jdbc.update("delete from order_refund where business_id = ?", id);
    jdbc.update("delete from payment_review where business_id = ?", id);
    jdbc.update("delete from payment_submission where business_id = ?", id);
    jdbc.update("delete from customer_order where business_id = ?", id);
    jdbc.update("delete from vendor_payment_method where business_id = ?", id);
    jdbc.update("delete from product where business_id = ?", id);
    jdbc.update("delete from business_membership where business_id = ?", id);
    if (notificationStaff != null)
      jdbc.update("delete from user_account where id=?", notificationStaff);
    jdbc.update("delete from business_account where id = ?", id);
    jdbc.update(
        "delete from user_account where identity_issuer = ? and identity_subject = ?",
        vendor.getIssuer().toString(),
        vendor.getSubject());
  }

  @Test
  void onlyOneShopperCanPayForLastUnitAndVerificationStartsFulfilment() throws Exception {
    var start = new CyclicBarrier(2);
    OrderService.OrderCreated first;
    OrderService.OrderCreated second;
    try (var executor = Executors.newFixedThreadPool(2)) {
      var buyerOne = executor.submit(() -> tryCheckout(start));
      var buyerTwo = executor.submit(() -> tryCheckout(start));
      first = buyerOne.get(10, TimeUnit.SECONDS);
      second = buyerTwo.get(10, TimeUnit.SECONDS);
    }
    assertThat((first == null) != (second == null)).isTrue();
    assertThat(orders.store(business.slug()).products()).isEmpty();
    String token = (first == null ? second : first).trackingUrl().substring("/track/".length());

    assertThat(payments.publicMethods(business.slug()).getFirst().paymentNumber()).isNull();
    payments.saveMethod(vendor, business.id(), "MTN_MOMO", "Updated recipient", "000000001", false);
    assertThat(payments.methodsForOrder(token).getFirst().recipientName())
        .isEqualTo("Original recipient");
    var evidence = payments.submit(token, method.id(), receipt());
    assertThat(evidence.hasEvidence()).isTrue();
    assertThat(evidence.status()).isEqualTo("SUBMITTED");
    assertThatThrownBy(() -> orders.cancelReservation(token))
        .isInstanceOf(ResponseStatusException.class);
    payments.review(vendor, business.id(), evidence.id(), "VERIFIED", null);
    assertThat(orders.track(token).fulfilmentStatus()).isEqualTo("PREPARING");
    assertThat(orders.store(business.slug()).products()).isEmpty();
  }

  @Test
  void notificationTargetsResolveOnlyWhileTheRecipientHasBusinessAccess() {
    var placed = orders.create(business.slug(), request("4".repeat(64)));
    var order = orders.list(vendor, business.id()).getFirst();
    var evidence = payments.submit(placed.trackingUrl().substring(7), method.id(), receipt());
    // Payment submissions need review; the reviewing owner is not alerted about their own action.
    assertThat(notifications.list(vendor, 0))
        .filteredOn(row -> placed.reference().equals(row.get("reference")))
        .extracting(row -> row.get("destination"))
        .containsOnly("/workspace/payments?business=" + business.id() + "&focus=" + order.id());
    payments.review(vendor, business.id(), evidence.id(), "VERIFIED", null);
    String query = "?business=" + business.id() + "&focus=" + order.id();
    assertThat(notifications.list(vendor, 0))
        .filteredOn(row -> placed.reference().equals(row.get("reference")))
        .extracting(row -> row.get("destination"))
        .containsOnly("/workspace/payments" + query);
    assertThat(orders.page(vendor, business.id(), 0, order.id()).entries())
        .extracting(OrderService.VendorOrderResponse::id)
        .containsExactly(order.id());
    assertThat(payments.page(vendor, business.id(), 0, order.id()).entries())
        .extracting(PaymentService.PaymentSubmissionView::id)
        .containsExactly(evidence.id());
    assertThat(orders.page(vendor, business.id(), 0, UUID.randomUUID()).entries()).isEmpty();

    jdbc.update("delete from business_membership where business_id=?", business.id());
    assertThat(notifications.list(vendor, 0))
        .isNotEmpty()
        .allSatisfy(row -> assertThat(row.get("destination")).isNull());
  }

  @Test
  void salesPeriodUsesCameroonOrderDatesAndPendingCountTracksReview() {
    var placed = orders.create(business.slug(), request("3".repeat(64)));
    String token = placed.trackingUrl().substring(7);
    var evidence = payments.submit(token, method.id(), receipt());
    assertThat(report.pendingPayments(vendor, business.id()).count()).isOne();
    for (var period : VendorSalesReport.Period.values()) {
      assertThat(report.summary(vendor, business.id(), period).netRevenue()).isZero();
    }
    payments.review(vendor, business.id(), evidence.id(), "VERIFIED", null);
    assertThat(report.pendingPayments(vendor, business.id()).count()).isZero();

    var today = java.time.LocalDate.now(VendorSalesReport.SALES_ZONE);
    var current = VendorSalesReport.range(VendorSalesReport.Period.DAY, today);
    jdbc.update(
        "update customer_order set created_at=? where id=?", current.start(), evidence.orderId());
    for (var period : VendorSalesReport.Period.values()) {
      assertThat(report.summary(vendor, business.id(), period).netRevenue())
          .isEqualByComparingTo("25000");
    }
    var earlier =
        VendorSalesReport.range(VendorSalesReport.Period.MONTH, today).start().minusMonths(2);
    jdbc.update("update customer_order set created_at=? where id=?", earlier, evidence.orderId());
    for (var period :
        List.of(
            VendorSalesReport.Period.DAY,
            VendorSalesReport.Period.WEEK,
            VendorSalesReport.Period.MONTH)) {
      var stats = report.summary(vendor, business.id(), period);
      assertThat(stats.netRevenue()).isZero();
      assertThat(stats.topProducts()).isEmpty();
    }
    assertThat(
            report
                .summary(
                    vendor, business.id(), VendorSalesReport.Period.MONTH, earlier.toLocalDate())
                .netRevenue())
        .isEqualByComparingTo("25000");
    assertThat(report.summary(vendor, business.id()).netRevenue()).isEqualByComparingTo("25000");
  }

  @Test
  void weekStartsOnMondayAndDecemberEndsAtTheNextYearInCameroon() {
    var sunday = java.time.LocalDate.of(2026, 12, 27);
    var week = VendorSalesReport.range(VendorSalesReport.Period.WEEK, sunday);
    var month = VendorSalesReport.range(VendorSalesReport.Period.MONTH, sunday);
    assertThat(week.start().toString()).isEqualTo("2026-12-21T00:00+01:00");
    assertThat(week.end().toString()).isEqualTo("2026-12-28T00:00+01:00");
    assertThat(month.end().toString()).isEqualTo("2027-01-01T00:00+01:00");
  }

  @Test
  void checkoutRetryUsesSameReservationAndCancellationRestoresOnce() throws Exception {
    var request = request("a".repeat(64));
    OrderService.OrderCreated created;
    var start = new CyclicBarrier(2);
    try (var executor = Executors.newFixedThreadPool(2)) {
      var first =
          executor.submit(() -> {
            start.await(5, TimeUnit.SECONDS);
            return orders.create(business.slug(), request);
          });
      var retry =
          executor.submit(() -> {
            start.await(5, TimeUnit.SECONDS);
            return orders.create(business.slug(), request);
          });
      created = first.get(15, TimeUnit.SECONDS);
      assertThat(retry.get(15, TimeUnit.SECONDS).trackingUrl()).isEqualTo(created.trackingUrl());
    }
    assertThat(orders.create(business.slug(), request).trackingUrl())
        .isEqualTo(created.trackingUrl());
    var changed =
        new OrderService.CreateOrderRequest(
            "Changed name",
            request.phone(),
            request.fulfilmentMethod(),
            request.deliveryAddress(),
            request.note(),
            request.items(),
            request.checkoutToken(),
            request.paymentMethodId(),
            request.expectedTotal());
    assertThatThrownBy(() -> orders.create(business.slug(), changed))
        .isInstanceOf(ResponseStatusException.class)
        .hasMessageContaining("CHECKOUT_CHANGED");

    String token = created.trackingUrl().substring("/track/".length());
    orders.cancelReservation(token);
    orders.cancelReservation(token);
    assertThat(orders.track(token).status()).isEqualTo("CANCELLED");
    assertThat(orders.store(business.slug()).products().getFirst().stockQuantity()).isEqualTo(1);
  }

  @Test
  void sharedStatusSurvivesCheckoutChangesAndCannotAuthorizeCancellation() {
    var created = orders.create(business.slug(), request("c".repeat(64)));
    UUID key = UUID.fromString(created.statusUrl().substring("/order-status/".length()));
    assertThat(orders.sharedStatus(key).reference()).isEqualTo(created.reference());
    assertThat(orders.list(vendor, business.id()).getFirst().statusUrl())
        .isEqualTo(created.statusUrl());
    assertThatThrownBy(() -> orders.cancelReservation(key.toString()))
        .isInstanceOf(ResponseStatusException.class);
    assertThatThrownBy(() -> orders.sharedStatus(UUID.randomUUID()))
        .isInstanceOf(ResponseStatusException.class);
    orders.cancelReservation(created.trackingUrl().substring("/track/".length()));
    assertThat(orders.sharedStatus(key).status()).isEqualTo("CANCELLED");
  }

  @Test
  void expiredCheckoutDisallowsPaymentAndRestoresStock() {
    var created = orders.create(business.slug(), request("b".repeat(64)));
    String token = created.trackingUrl().substring("/track/".length());
    UUID orderId =
        jdbc.queryForObject(
            "update customer_order set reservation_expires_at = now() - interval '1 minute' where reference = ? returning id",
            UUID.class,
            created.reference());
    assertThat(payments.methodsForOrder(token)).isEmpty();
    assertThatThrownBy(() -> payments.submit(token, method.id(), receipt()))
        .isInstanceOf(ResponseStatusException.class);
    orders.expireReservation(orderId, Instant.now());
    assertThat(orders.track(token).status()).isEqualTo("EXPIRED");
    assertThat(orders.store(business.slug()).products().getFirst().stockQuantity()).isEqualTo(1);
  }

  @Test
  void quotesTheDeliveryFeeAndKeepsReservedStockOutOfVendorEdits() {
    jdbc.update("update business_account set delivery_fee = 1500 where id = ?", business.id());
    var lines = List.of(new OrderService.OrderLine(product.getId(), 1));
    var staleTotal =
        new OrderService.CreateOrderRequest(
            "Example shopper",
            "000000000",
            "DELIVERY",
            "Example address",
            null,
            lines,
            null,
            method.id(),
            new BigDecimal("25000"));
    assertThatThrownBy(() -> orders.create(business.slug(), staleTotal))
        .isInstanceOf(ResponseStatusException.class)
        .hasMessageContaining("TOTAL_CHANGED");
    assertThat(orders.store(business.slug()).products().getFirst().stockQuantity()).isEqualTo(1);

    var current =
        new OrderService.CreateOrderRequest(
            "Example shopper",
            "000000000",
            "DELIVERY",
            "Example address",
            null,
            lines,
            null,
            method.id(),
            new BigDecimal("26500"));
    assertThat(orders.create(business.slug(), current).total()).isEqualByComparingTo("26500");
    var edit =
        new ProductService.ProductRequest(
            product.getProductCode(),
            "Edited dress",
            null,
            "Clothing",
            product.getPrice(),
            1,
            null,
            1);
    assertThat(catalogue.update(vendor, business.id(), product.getId(), edit).stockQuantity())
        .isZero();
    assertThat(orders.store(business.slug()).products()).isEmpty();
  }

  @Test
  void refundsAreScopedRecordedOnlyOnceAndReflectedInStockAndReporting() throws Exception {
    UUID businessId = business.id();
    var created = orders.create(business.slug(), request(null));
    String token = created.trackingUrl().substring("/track/".length());
    var order = orders.list(vendor, businessId).getFirst();
    UUID lineId = order.items().getFirst().id();
    var credit =
        new OrderRefundService.RefundRequest(
            UUID.randomUUID(),
            lineId,
            new BigDecimal("7500"),
            0,
            "EXAMPLE-credit",
            "Agreed partial credit");
    assertThatThrownBy(() -> refunds.record(vendor, businessId, order.id(), credit))
        .isInstanceOf(ResponseStatusException.class)
        .hasMessageContaining("verified");
    var proof = payments.submit(token, method.id(), receipt());
    payments.review(vendor, businessId, proof.id(), "VERIFIED", null);
    var barrier = new CyclicBarrier(2);
    try (var executor = Executors.newFixedThreadPool(2)) {
      var first =
          executor.submit(() -> {
            barrier.await(5, TimeUnit.SECONDS);
            return refunds.record(vendor, businessId, order.id(), credit);
          });
      var second =
          executor.submit(() -> {
            barrier.await(5, TimeUnit.SECONDS);
            return refunds.record(vendor, businessId, order.id(), credit);
          });
      assertThat(first.get(10, TimeUnit.SECONDS).id())
          .isEqualTo(second.get(10, TimeUnit.SECONDS).id());
    }
    assertThat(refunds.history(vendor, businessId, order.id())).hasSize(1);
    assertThatThrownBy(() ->
            refunds.record(
                vendor,
                businessId,
                order.id(),
                new OrderRefundService.RefundRequest(
                    credit.requestKey(),
                    lineId,
                    BigDecimal.ONE,
                    0,
                    credit.reference(),
                    credit.reason())))
        .isInstanceOf(ResponseStatusException.class)
        .hasMessageContaining("key already used");
    assertThatThrownBy(() ->
            refunds.record(
                vendor,
                businessId,
                order.id(),
                new OrderRefundService.RefundRequest(
                    UUID.randomUUID(),
                    lineId,
                    new BigDecimal("17500.01"),
                    0,
                    "EXAMPLE-over",
                    "Over limit")))
        .isInstanceOf(ResponseStatusException.class)
        .hasMessageContaining("exceeds");
    assertThatThrownBy(() ->
            refunds.record(
                vendor,
                businessId,
                order.id(),
                new OrderRefundService.RefundRequest(
                    UUID.randomUUID(),
                    UUID.randomUUID(),
                    BigDecimal.ONE,
                    0,
                    "EXAMPLE-missing",
                    "Missing line")))
        .isInstanceOf(ResponseStatusException.class)
        .hasMessageContaining("404");
    var outsider =
        Jwt.withTokenValue("synthetic-outsider")
            .header("alg", "none")
            .issuer(vendor.getIssuer().toString())
            .subject(UUID.randomUUID().toString())
            .build();
    assertThatThrownBy(() -> refunds.record(outsider, businessId, order.id(), credit))
        .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
    assertThatThrownBy(() -> report.summary(outsider, businessId))
        .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
    var stats = report.summary(vendor, businessId);
    assertThat(stats.orderCount()).isEqualTo(1);
    assertThat(stats.verifiedCount()).isEqualTo(1);
    assertThat(stats.netRevenue()).isEqualByComparingTo("17500");
    assertThat(stats.averageOrderValue()).isEqualByComparingTo("17500");
    assertThat(stats.unavailableProducts()).isEqualTo(1);
    assertThat(stats.topProducts().getFirst().revenue()).isEqualByComparingTo("17500");

    var returned =
        new OrderRefundService.RefundRequest(
            UUID.randomUUID(),
            lineId,
            new BigDecimal("17500"),
            1,
            "EXAMPLE-balance",
            "Item returned to stock");
    refunds.record(vendor, businessId, order.id(), returned);
    assertThat(refunds.record(vendor, businessId, order.id(), returned).requestKey())
        .isEqualTo(returned.requestKey());
    assertThat(orders.track(token).status()).isEqualTo("CANCELLED");
    assertThat(orders.track(token).refundedAmount()).isEqualByComparingTo("25000");
    assertThat(products.findById(product.getId()).orElseThrow().getStockQuantity()).isOne();
    assertThat(report.summary(vendor, businessId).topProducts()).isEmpty();
    assertThat(report.summary(vendor, businessId).netRevenue()).isZero();
    assertThat(history.customer(token, 0))
        .isEqualTo(history.vendor(vendor, businessId, order.id(), 0))
        .extracting(OrderHistoryController.HistoryEntry::status)
        .contains("NEW", "SUBMITTED", "VERIFIED", "ACCEPTED", "RECORDED", "CANCELLED");
    assertThat(history.customer(token, 1)).isEmpty();
  }

  @Test
  void deliveryRefundUsesOriginalFeeAndLeavesProductAndCompletedOrderUntouched() {
    jdbc.update("update business_account set delivery_fee=1500 where id=?", business.id());
    var req =
        new OrderService.CreateOrderRequest(
            "Example shopper",
            "000000000",
            "DELIVERY",
            "Example street",
            null,
            List.of(new OrderService.OrderLine(product.getId(), 1)),
            null,
            method.id(),
            new BigDecimal("26500"));
    String token = orders.create(business.slug(), req).trackingUrl().substring("/track/".length());
    var proof = payments.submit(token, method.id(), receipt());
    payments.review(vendor, business.id(), proof.id(), "VERIFIED", null);
    orders.fulfil(vendor, business.id(), proof.orderId(), "DISPATCHED");
    orders.fulfil(vendor, business.id(), proof.orderId(), "DELIVERED");
    jdbc.update("update business_account set delivery_fee=5000 where id=?", business.id());
    assertThatThrownBy(() ->
            refunds.record(
                vendor,
                business.id(),
                proof.orderId(),
                new OrderRefundService.RefundRequest(
                    UUID.randomUUID(),
                    null,
                    new BigDecimal("1501"),
                    0,
                    "EXAMPLE-high",
                    "Late delivery")))
        .isInstanceOf(ResponseStatusException.class)
        .hasMessageContaining("exceeds");
    refunds.record(
        vendor,
        business.id(),
        proof.orderId(),
        new OrderRefundService.RefundRequest(
            UUID.randomUUID(), null, new BigDecimal("1500"), 0, "EXAMPLE-late", "Late delivery"));
    assertThat(orders.track(token).status()).isEqualTo("COMPLETED");
    assertThat(orders.track(token).refundedAmount()).isEqualByComparingTo("1500");
    assertThat(report.summary(vendor, business.id()).topProducts().getFirst().revenue())
        .isEqualByComparingTo("25000");
  }

  @Test
  void vendorSeesReusedReceiptsAcrossOrdersAndRejectedStockExpires() {
    jdbc.update("update product set stock_quantity=2 where id=?", product.getId());
    String first =
        orders.create(business.slug(), request(null)).trackingUrl().substring("/track/".length());
    String second =
        orders.create(business.slug(), request(null)).trackingUrl().substring("/track/".length());
    var evidence = payments.submit(first, method.id(), receipt());
    assertThat(payments.submit(second, method.id(), receipt()).duplicateEvidence()).isFalse();
    assertThat(payments.list(vendor, business.id()))
        .hasSize(2)
        .allMatch(PaymentService.PaymentSubmissionView::duplicateEvidence);
    payments.review(vendor, business.id(), evidence.id(), "REJECTED", "No corresponding transfer");
    assertThat(payments.methodsForOrder(first)).hasSize(1);
    jdbc.update(
        "update customer_order set reservation_expires_at=now()-interval '1 second' where id=?",
        evidence.orderId());
    orders.expireReservation(evidence.orderId(), Instant.now());
    assertThat(orders.track(first).status()).isEqualTo("EXPIRED");
    assertThat(orders.track(second).paymentStatus()).isEqualTo("SUBMITTED");
    assertThat(products.findById(product.getId()).orElseThrow().getStockQuantity()).isOne();
  }

  @Test
  void stockOnlyReturnRestocksOnceWithoutRecordingCash() {
    String token =
        orders.create(business.slug(), request(null)).trackingUrl().substring("/track/".length());
    var proof = payments.submit(token, method.id(), receipt());
    payments.review(vendor, business.id(), proof.id(), "VERIFIED", null);
    orders.fulfil(vendor, business.id(), proof.orderId(), "READY_FOR_PICKUP");
    orders.fulfil(vendor, business.id(), proof.orderId(), "COMPLETED");
    UUID item = orders.list(vendor, business.id()).getFirst().items().getFirst().id();
    var returned =
        new OrderRefundService.RefundRequest(
            UUID.randomUUID(), item, BigDecimal.ZERO, 1, "RETURN-001", "Merchandise received");
    refunds.record(vendor, business.id(), proof.orderId(), returned);
    refunds.record(vendor, business.id(), proof.orderId(), returned);
    assertThat(products.findById(product.getId()).orElseThrow().getStockQuantity()).isOne();
    assertThat(orders.track(token).refundedAmount()).isZero();
    assertThat(report.summary(vendor, business.id()).netRevenue()).isEqualByComparingTo("25000");
    assertThat(history.customer(token, 0))
        .extracting(OrderHistoryController.HistoryEntry::kind)
        .contains("RETURN");
    var repeated =
        new OrderRefundService.RefundRequest(
            UUID.randomUUID(), item, BigDecimal.ZERO, 1, "RETURN-002", "Duplicate units");
    assertThatThrownBy(() -> refunds.record(vendor, business.id(), proof.orderId(), repeated))
        .isInstanceOf(ResponseStatusException.class);
  }

  @Test
  void overviewCalculatesVerifiedThirtyDaySalesAndExcludesArchivedStockAlerts() {
    UUID businessId = business.id();
    jdbc.update("update product set stock_quantity=3 where id=?", product.getId());
    products.saveAndFlush(
        new Product(businessId, "HIDDEN", "Archived item", null, null, BigDecimal.TEN, 0, null));
    jdbc.update(
        "update product set archived=true where business_id=? and product_code='HIDDEN'",
        businessId);
    for (String label : List.of("RECENT", "OLD", "PENDING")) {
      String token =
          orders.create(business.slug(), request(null)).trackingUrl().substring("/track/".length());
      var proof = payments.submit(token, method.id(), receipt());
      if (!label.equals("PENDING"))
        payments.review(vendor, businessId, proof.id(), "VERIFIED", null);
      if (label.equals("OLD"))
        jdbc.update(
            "update customer_order set created_at=now()-interval '31 days' where id=?",
            proof.orderId());
    }
    var overview = report.overview(vendor, businessId);
    assertThat(overview.periodSales()).isEqualByComparingTo("25000");
    assertThat(overview.newOrders()).isOne();
    assertThat(overview.activeOrders()).isEqualTo(2);
    assertThat(overview.pendingPayments()).isOne();
    assertThat(overview.recentOrders()).hasSize(3);
    assertThat(overview.inventoryAlerts()).isOne();
    assertThat(overview.attentionProducts())
        .extracting(VendorSalesReport.StockAlert::name)
        .containsExactly("Midi dress");
  }

  @Test
  void rejectedOrdersNeverCountAsVerifiedRevenueOrBestSellers() throws Exception {
    jdbc.update("update product set stock_quantity=2 where id=?", product.getId());
    String rejectedToken =
        orders.create(business.slug(), request(null)).trackingUrl().substring("/track/".length());
    var rejectedProof = payments.submit(rejectedToken, method.id(), receipt());
    payments.review(vendor, business.id(), rejectedProof.id(), "VERIFIED", null);
    // Simulate a legacy order rejected after its payment was already verified.
    jdbc.update(
        "update customer_order set order_status='REJECTED' where id=?", rejectedProof.orderId());
    String soldToken =
        orders.create(business.slug(), request(null)).trackingUrl().substring("/track/".length());
    var soldProof = payments.submit(soldToken, method.id(), receipt());
    payments.review(vendor, business.id(), soldProof.id(), "VERIFIED", null);

    var stats = report.summary(vendor, business.id());
    assertThat(stats.orderCount()).isEqualTo(2);
    assertThat(stats.verifiedCount()).isOne();
    assertThat(stats.grossRevenue()).isEqualByComparingTo("25000");
    assertThat(stats.netRevenue()).isEqualByComparingTo("25000");
    assertThat(stats.averageOrderValue()).isEqualByComparingTo("25000");
    assertThat(stats.topProducts())
        .singleElement()
        .satisfies(item -> assertThat(item.revenue()).isEqualByComparingTo("25000"));
    assertThat(report.overview(vendor, business.id()).periodSales()).isEqualByComparingTo("25000");

    String reference =
        jdbc.queryForObject(
            "select reference from customer_order where id=?",
            String.class,
            rejectedProof.orderId());
    var csv = new org.springframework.mock.web.MockHttpServletResponse();
    report.download(
        vendor,
        business.id(),
        VendorSalesReport.Period.ALL,
        VendorSalesReport.ExportType.ORDERS,
        null,
        csv);
    assertThat(
            java.util.Arrays.stream(csv.getContentAsString().split("\r\n"))
                .filter(row -> row.contains(reference))
                .findFirst()
                .orElseThrow())
        .endsWith("\"Rejected\",\"Verified\",\"25000.00\",\"0.00\",\"0\"");
  }

  @Test
  void unpaidHoldsStayOutOfTheVendorQueueAndOnePhoneKeepsThree() {
    jdbc.update("update product set stock_quantity=10 where id=?", product.getId());
    var first = orders.create(business.slug(), request(null));
    orders.create(business.slug(), request(null));
    orders.create(business.slug(), request(null));
    assertThatThrownBy(() -> orders.create(business.slug(), request(null)))
        .isInstanceOfSatisfying(
            ResponseStatusException.class,
            error -> {
              assertThat(error.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
              assertThat(error.getReason()).isEqualTo("TOO_MANY_PENDING_ORDERS");
            });

    assertThat(orders.page(vendor, business.id(), 0).entries()).isEmpty();
    assertThat(orders.page(vendor, business.id(), 0, null, "", "NEW").entries()).isEmpty();
    assertThat(report.overview(vendor, business.id()).newOrders()).isZero();
    assertThat(report.overview(vendor, business.id()).recentOrders()).isEmpty();
    var held = orders.list(vendor, business.id()).getFirst();
    assertThat(orders.page(vendor, business.id(), 0, held.id()).entries())
        .extracting(OrderService.VendorOrderResponse::reference)
        .containsExactly(held.reference());

    payments.submit(first.trackingUrl().substring("/track/".length()), method.id(), receipt());
    assertThat(orders.page(vendor, business.id(), 0).entries())
        .extracting(OrderService.VendorOrderResponse::reference)
        .containsExactly(first.reference());
    assertThat(report.overview(vendor, business.id()).newOrders()).isOne();
    assertThat(report.overview(vendor, business.id()).recentOrders()).hasSize(1);
  }

  static final byte[] RECEIPT_BYTES =
      java.util.Base64.getDecoder()
          .decode(
              "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4AWJSCbL9D8JMDFAAAAAA//+iu436AAAABklEQVQDACuSA2kghaXwAAAAAElFTkSuQmCC");

  static org.springframework.mock.web.MockMultipartFile receipt() {
    return new org.springframework.mock.web.MockMultipartFile(
        "evidence", "receipt.png", "image/png", RECEIPT_BYTES);
  }

  private OrderService.OrderCreated tryCheckout(CyclicBarrier start) throws Exception {
    start.await(5, TimeUnit.SECONDS);
    try {
      return orders.create(business.slug(), request(null));
    } catch (ResponseStatusException error) {
      assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
      assertThat(error.getReason()).isEqualTo("STOCK_UNAVAILABLE");
      return null;
    }
  }

  private OrderService.CreateOrderRequest request(String checkoutToken) {
    return new OrderService.CreateOrderRequest(
        "Example shopper",
        "000000000",
        "PICKUP",
        null,
        null,
        List.of(new OrderService.OrderLine(product.getId(), 1)),
        checkoutToken,
        method.id(),
        new BigDecimal("25000"));
  }
}
