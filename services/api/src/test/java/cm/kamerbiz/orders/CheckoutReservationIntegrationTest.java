package cm.kamerbiz.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import cm.kamerbiz.business.BusinessService;
import cm.kamerbiz.catalog.Product;
import cm.kamerbiz.catalog.ProductRepository;
import cm.kamerbiz.catalog.ProductService;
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
  @Autowired private JdbcTemplate jdbc;

  private BusinessService.BusinessResponse business;
  private Product product;
  private PaymentService.PaymentMethodView method;
  private Jwt vendor;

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

  @AfterEach
  void cleanUp() {
    if (business == null) return;
    UUID id = business.id();
    jdbc.update("delete from payment_review where business_id = ?", id);
    jdbc.update("delete from payment_submission where business_id = ?", id);
    jdbc.update("delete from customer_order where business_id = ?", id);
    jdbc.update("delete from vendor_payment_method where business_id = ?", id);
    jdbc.update("delete from product where business_id = ?", id);
    jdbc.update("delete from business_membership where business_id = ?", id);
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
    var evidence = payments.submit(token, method.id(), "DEMO-12345", null);
    assertThat(evidence.hasEvidence()).isFalse();
    assertThat(evidence.status()).isEqualTo("SUBMITTED");
    assertThatThrownBy(() -> orders.cancelReservation(token))
        .isInstanceOf(ResponseStatusException.class);
    payments.review(vendor, business.id(), evidence.id(), "VERIFIED", null);
    assertThat(orders.track(token).fulfilmentStatus()).isEqualTo("PREPARING");
    assertThat(orders.store(business.slug()).products()).isEmpty();
  }

  @Test
  void checkoutRetryUsesSameReservationAndCancellationRestoresOnce() {
    var request = request("a".repeat(64));
    var created = orders.create(business.slug(), request);
    assertThat(orders.create(business.slug(), request).trackingUrl())
        .isEqualTo(created.trackingUrl());

    String token = created.trackingUrl().substring("/track/".length());
    orders.cancelReservation(token);
    orders.cancelReservation(token);
    assertThat(orders.track(token).status()).isEqualTo("CANCELLED");
    assertThat(orders.store(business.slug()).products().getFirst().stockQuantity()).isEqualTo(1);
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
    assertThatThrownBy(() -> payments.submit(token, method.id(), "DEMO-LATE", null))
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
