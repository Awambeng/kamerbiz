package cm.kamerbiz.agents;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import cm.kamerbiz.business.BusinessService;
import cm.kamerbiz.catalog.Product;
import cm.kamerbiz.catalog.ProductRepository;
import cm.kamerbiz.identity.NotificationController;
import cm.kamerbiz.orders.OrderRefundService;
import cm.kamerbiz.orders.OrderService;
import cm.kamerbiz.orders.PaymentService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.context.transaction.TestTransaction;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class AgentNetworkIntegrationTest {
  @Autowired AgentSharingService sharing;
  @Autowired NotificationController notifications;
  @Autowired MockMvc http;
  @Autowired AgentNetworkService network;
  @Autowired CommissionService ledger;
  @Autowired CommissionResolutionService resolutions;
  @Autowired BusinessService businesses;
  @Autowired ProductRepository products;
  @Autowired PaymentService payments;
  @Autowired OrderService orders;
  @Autowired OrderRefundService refunds;
  @Autowired JdbcTemplate jdbc;

  @org.springframework.test.context.bean.override.mockito.MockitoBean
  software.amazon.awssdk.services.s3.S3Client storage;

  final Jwt vendor = identity(), agent = identity(), rival = identity();
  BusinessService.BusinessResponse shop;
  Product product;
  UUID method;

  static final byte[] RECEIPT_BYTES =
      java.util.Base64.getDecoder()
          .decode(
              "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4AWJSCbL9D8JMDFAAAAAA//+iu436AAAABklEQVQDACuSA2kghaXwAAAAAElFTkSuQmCC");

  static org.springframework.mock.web.MockMultipartFile receipt() {
    return new org.springframework.mock.web.MockMultipartFile(
        "evidence", "receipt.png", "image/png", RECEIPT_BYTES);
  }

  static Jwt identity() {
    return Jwt.withTokenValue("synthetic")
        .header("alg", "none")
        .issuer("http://localhost/test")
        .subject(UUID.randomUUID().toString())
        .build();
  }

  @BeforeEach
  void setUp() {
    shop =
        businesses.create(
            vendor, new BusinessService.CreateBusinessRequest("Shop " + UUID.randomUUID()));
    product =
        products.saveAndFlush(
            new Product(shop.id(), "K", "Basket", null, "Goods", new BigDecimal("250"), 20, null));
    method = payments.saveMethod(vendor, shop.id(), "MTN_MOMO", "Demo", "000000000", true).id();
    network.enroll(agent, new AgentNetworkService.ProfileUpdate("600000001", "QA Recipient"));
    network.enroll(rival, new AgentNetworkService.ProfileUpdate("600000002", "QA Recipient"));
    configure("PERCENT", "12.50");
  }

  @Test
  void sharedReferralsOfferPublishedAgentSelectionWithoutBlockingTheVendor() throws Exception {
    String slug = "agent-" + UUID.randomUUID();
    jdbc.update(
        "insert into agent_storefront(agent_id,slug,name,published) values(?,?,?,true)",
        network.agentId(agent),
        slug,
        "Agent selection");
    String token = link(agent);
    http.perform(get("/api/v1/public/referrals/" + token))
        .andExpect(status().isSeeOther())
        .andExpect(
            header()
                .string(
                    "Location",
                    "/store/" + shop.slug() + "/p/" + product.getId() + "?agent=" + slug));
    jdbc.update(
        "update agent_storefront set published=false where agent_id=?", network.agentId(agent));
    assertThat(network.visit(token, null).agentStoreSlug()).isNull();
  }

  @Test
  void separateGuestPhoneEarnsFiveHundredAndPayoutNeedsNoTypedReference() {
    product =
        products.saveAndFlush(
            new Product(
                shop.id(),
                "POUCH",
                "Pouch",
                null,
                "Accessories",
                new BigDecimal("6500"),
                10,
                null));
    configure("FIXED", "500");
    var created = buy(network.visit(link(agent), null).browserToken(), "600000003", 1);
    var submitted = payments.submit(created.trackingUrl().substring(7), method, receipt());
    payments.review(vendor, shop.id(), submitted.id(), "VERIFIED", null);
    var order = orders.list(vendor, shop.id()).getFirst();
    orders.fulfil(vendor, shop.id(), order.id(), "READY_FOR_PICKUP");
    orders.fulfil(vendor, shop.id(), order.id(), "COMPLETED");
    var commission = ledger.agentCommissions(agent, 0).getFirst();
    assertThat(commission.status()).isEqualTo("PAYABLE");
    assertThat(commission.amount()).isEqualByComparingTo("500");
    var request =
        new CommissionService.PayoutRequest(
            commission.agentId(),
            List.of(commission.id()),
            new BigDecimal("500"),
            "MTN_MOMO",
            null,
            LocalDate.now().minusDays(1),
            UUID.randomUUID());
    var paid = ledger.recordPayout(vendor, shop.id(), request);
    assertThat(paid.reference()).startsWith("KB-PAYOUT-");
    assertThat(ledger.recordPayout(vendor, shop.id(), request).id()).isEqualTo(paid.id());
    buy(network.visit(link(agent), null).browserToken(), "600000001", 1);
    assertThat(ledger.agentCommissions(agent, 0)).hasSize(1);
  }

  @Test
  void savedPromotionFiltersApplyBeforePaginationAndRemainAgentScoped() throws Exception {
    String prefix = "Polish " + UUID.randomUUID();
    String category = "Category " + UUID.randomUUID();
    for (int index = 0; index < 52; index++) {
      var item =
          products.saveAndFlush(
              new Product(
                  shop.id(),
                  "POL" + index,
                  prefix + String.format(" %02d", index),
                  null,
                  category,
                  new BigDecimal("250"),
                  20,
                  null));
      network.configure(
          vendor,
          shop.id(),
          item.getId(),
          new AgentNetworkService.Terms(true, "FIXED", BigDecimal.TEN, ""));
      network.link(agent, item.getId());
    }
    assertThat(ledger.agentPerformance(agent, 0)).hasSize(50);
    assertThat(ledger.agentPerformance(agent, 1)).hasSize(2);
    assertThat(
            ledger.agentPerformance(
                agent, 0, prefix + " 51", category.toLowerCase(), shop.slug(), "AVAILABLE", "name"))
        .singleElement()
        .satisfies(row -> assertThat(row.name()).isEqualTo(prefix + " 51"));
    assertThat(ledger.agentPerformance(agent, 0, "", category, "other-vendor", "ALL", "orders"))
        .isEmpty();
    assertThat(ledger.agentPerformance(agent, 0, "", category, "", "UNAVAILABLE", "clicks"))
        .isEmpty();
    jdbc.update(
        "UPDATE referral_link SET clicks=77 WHERE agent_id=? AND product_id=(SELECT id FROM product WHERE name=?)",
        network.agentId(agent),
        prefix + " 51");
    var mostClicked = ledger.agentPerformance(agent, 0, "", "", "", "ALL", "clicks").getFirst();
    assertThat(mostClicked.name()).isEqualTo(prefix + " 51");
    network.configure(
        vendor,
        shop.id(),
        mostClicked.id(),
        new AgentNetworkService.Terms(false, "FIXED", BigDecimal.ZERO, null));
    assertThat(ledger.agentPerformance(agent, 0, "", category, "", "UNAVAILABLE", "clicks"))
        .singleElement()
        .satisfies(row -> assertThat(row.id()).isEqualTo(mostClicked.id()));
    var purchase = buy(network.visit(link(agent), null).browserToken(), "600000003", 1);
    var payment = payments.submit(purchase.trackingUrl().substring(7), method, receipt());
    payments.review(vendor, shop.id(), payment.id(), "VERIFIED", null);
    var order = orders.list(vendor, shop.id()).getFirst();
    orders.fulfil(vendor, shop.id(), order.id(), "READY_FOR_PICKUP");
    orders.fulfil(vendor, shop.id(), order.id(), "COMPLETED");
    assertThat(ledger.agentPerformance(agent, 0, "", "", "", "ALL", "earnings").getFirst().id())
        .isEqualTo(product.getId());
    assertThat(ledger.promotionFilters(agent).categories()).contains(category);
    assertThat(ledger.promotionFilters(agent).vendors())
        .extracting(CommissionService.PromotionVendor::slug)
        .containsExactly(shop.slug());
    assertThat(ledger.promotionFilters(rival).vendors()).isEmpty();
    assertThat(ledger.agentPerformance(rival, 0, prefix, "", "", "ALL", "earnings")).isEmpty();
    http.perform(get("/api/v1/agent/performance").param("sort", "invalid").with(jwt().jwt(agent)))
        .andExpect(status().isBadRequest());
    http.perform(
            get("/api/v1/agent/performance")
                .param("availability", "invalid")
                .with(jwt().jwt(agent)))
        .andExpect(status().isBadRequest());
    http.perform(get("/api/v1/agent/performance").param("page", "-1").with(jwt().jwt(agent)))
        .andExpect(status().isBadRequest());
  }

  @Test
  void promotionDashboardIncludesUnclickedLinksAndPreservesPausedHistory() throws Exception {
    assertThat(ledger.agentPerformance(agent, 0)).isEmpty();
    String token = link(agent);
    String category = "Promotion QA " + UUID.randomUUID();
    jdbc.update("UPDATE product SET category=? WHERE id=?", category, product.getId());
    assertThat(network.categories(agent)).contains(category);
    assertThat(network.offers(agent, "Basket", category.toLowerCase(), 0))
        .extracting(AgentNetworkService.Offer::productId)
        .contains(product.getId());
    http.perform(get("/api/v1/agent/offer-categories").with(jwt().jwt(agent)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", org.hamcrest.Matchers.hasItem(category)));
    http.perform(get("/api/v1/agent/performance").with(jwt().jwt(agent)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].referralUrl").value("/api/v1/public/referrals/" + token))
        .andExpect(jsonPath("$[0].attributionDays").value(30))
        .andExpect(jsonPath("$[0].available").value(true));
    assertThat(ledger.agentPerformance(agent, 0))
        .singleElement()
        .satisfies(row -> {
          assertThat(row.businessName()).isEqualTo(shop.name());
          assertThat(row.category()).isEqualTo(category);
          assertThat(row.clicks()).isZero();
          assertThat(row.pending()).isZero();
          assertThat(row.trafficComparisonReady()).isFalse();
        });
    assertThat(ledger.agentPerformance(rival, 0)).isEmpty();
    network.configure(
        vendor,
        shop.id(),
        product.getId(),
        new AgentNetworkService.Terms(false, "FIXED", BigDecimal.ZERO, null));
    assertThat(network.categories(agent)).doesNotContain(category);
    assertThat(ledger.agentPerformance(agent, 0))
        .singleElement()
        .satisfies(row -> {
          assertThat(row.available()).isFalse();
          assertThat(row.referralUrl()).endsWith(token);
        });
  }

  @Test
  void dailyTrafficCountsValidClicksAndComparesCompleteCameroonDays() {
    String token = link(agent);
    network.visit(token, null);
    network.visit(token, null);
    assertThat(ledger.promotionTraffic(agent, product.getId()))
        .hasSize(14)
        .allSatisfy(day -> assertThat(day.clicks()).isNull());
    assertThatThrownBy(() -> ledger.promotionTraffic(rival, product.getId()))
        .isInstanceOf(ResponseStatusException.class);
    assertThat(
            jdbc.queryForObject(
                "SELECT clicks FROM referral_daily_traffic WHERE token=?", Long.class, token))
        .isEqualTo(2);
    jdbc.update(
        "UPDATE referral_link SET traffic_started_at=now()-interval '16 days' WHERE token=?",
        token);
    jdbc.update(
        """
        INSERT INTO referral_daily_traffic(token,day,clicks) VALUES
          (?,(statement_timestamp() AT TIME ZONE 'Africa/Douala')::date-1,5),
          (?,(statement_timestamp() AT TIME ZONE 'Africa/Douala')::date-7,3),
          (?,(statement_timestamp() AT TIME ZONE 'Africa/Douala')::date-8,4),
          (?,(statement_timestamp() AT TIME ZONE 'Africa/Douala')::date-14,2),
          (?,(statement_timestamp() AT TIME ZONE 'Africa/Douala')::date-15,100)
        """,
        token,
        token,
        token,
        token,
        token);
    assertThat(ledger.agentPerformance(agent, 0))
        .singleElement()
        .satisfies(row -> {
          assertThat(row.recentClicks()).isEqualTo(8);
          assertThat(row.previousClicks()).isEqualTo(6);
          assertThat(row.trafficComparisonReady()).isTrue();
          assertThat(row.clicks()).isEqualTo(2);
        });
    assertThat(ledger.promotionTraffic(agent, product.getId()))
        .hasSize(14)
        .allSatisfy(day -> assertThat(day.clicks()).isNotNull());
    assertThat(ledger.promotionTraffic(agent, product.getId()).getLast().clicks()).isEqualTo(5);
    network.configure(
        vendor,
        shop.id(),
        product.getId(),
        new AgentNetworkService.Terms(false, "FIXED", BigDecimal.ZERO, null));
    assertThatThrownBy(() -> network.visit(token, null))
        .isInstanceOf(ResponseStatusException.class);
    assertThat(
            jdbc.queryForObject(
                "SELECT sum(clicks) FROM referral_daily_traffic WHERE token=?", Long.class, token))
        .isEqualTo(116);
  }

  @Test
  void memorableCodesStayStableWhenPayoutDetailsChange() {
    String code = network.profile(agent).salesCode();
    assertThat(code).matches("QA-[0-9]{6}");
    network.enroll(agent, new AgentNetworkService.ProfileUpdate("600000009", "Changed name"));
    assertThat(network.profile(agent).salesCode()).isEqualTo(code);
    assertThat(network.profile(rival).salesCode()).isNotEqualTo(code);
  }

  @Test
  void payoutProofIsPrivateValidatedAndImmutable() throws Exception {
    var created = buy(network.visit(link(agent), null).browserToken(), "600000003", 1);
    var submitted = payments.submit(created.trackingUrl().substring(7), method, receipt());
    payments.review(vendor, shop.id(), submitted.id(), "VERIFIED", null);
    var order = orders.list(vendor, shop.id()).getFirst();
    orders.fulfil(vendor, shop.id(), order.id(), "READY_FOR_PICKUP");
    orders.fulfil(vendor, shop.id(), order.id(), "COMPLETED");
    var commission = ledger.agentCommissions(agent, 0).getFirst();
    var paid =
        ledger.recordPayout(
            vendor, shop.id(), payout(commission, commission.amount().toPlainString()));
    var out = new java.io.ByteArrayOutputStream();
    javax.imageio.ImageIO.write(
        new java.awt.image.BufferedImage(2, 2, java.awt.image.BufferedImage.TYPE_INT_RGB),
        "png",
        out);
    byte[] bytes = out.toByteArray();
    String path = "/api/v1/businesses/" + shop.id() + "/payouts/" + paid.id() + "/evidence";
    var proof =
        new org.springframework.mock.web.MockMultipartFile(
            "evidence", "proof.png", "image/png", bytes);
    http.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart(path)
                .file(proof)
                .with(jwt().jwt(rival)))
        .andExpect(status().isForbidden());
    http.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart(path)
                .file(
                    new org.springframework.mock.web.MockMultipartFile(
                        "evidence", "fake.png", "image/png", new byte[] {1, 2, 3}))
                .with(jwt().jwt(vendor)))
        .andExpect(status().isBadRequest());
    http.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart(path)
                .file(proof)
                .with(jwt().jwt(vendor)))
        .andExpect(status().isNoContent());
    http.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart(path)
                .file(proof)
                .with(jwt().jwt(vendor)))
        .andExpect(status().isNoContent());
    http.perform(get("/api/v1/agent/payouts/" + paid.id() + "/evidence").with(jwt().jwt(agent)))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
                .bytes(bytes));
    http.perform(get("/api/v1/agent/payouts/" + paid.id() + "/evidence").with(jwt().jwt(rival)))
        .andExpect(status().isNotFound());
    assertThat(ledger.agentPayouts(agent, 0).getFirst().hasEvidence()).isTrue();
  }

  @Test
  void sharingKitKeepsAuthoritativePriceAndDoesNotRecordClicks() throws Exception {
    var details = sharing.material(agent, product.getId(), "fr").details();
    assertThat(details.price()).isEqualByComparingTo("250");
    assertThat(details.caption()).contains("250 FCFA", "Vendu par", shop.name());
    assertThat(details.caption()).doesNotContain("Pilot terms", "600000001", "QA Recipient");
    assertThat(sharing.material(agent, product.getId(), "en").details().referralUrl())
        .isEqualTo(details.referralUrl());
    assertThat(
            jdbc.queryForObject(
                "select coalesce(sum(clicks),0) from referral_link where product_id=?",
                Integer.class,
                product.getId()))
        .isZero();
    http.perform(
            get("/api/v1/agent/products/" + product.getId() + "/sharing-kit")
                .with(jwt().jwt(agent))
                .param("price", "1"))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(jsonPath("$.details.price").value("250.00"))
        .andExpect(jsonPath("$.photoIncluded").value(false));
  }

  @Test
  void sharingRejectsUnenrolledOwnersPausedAndUnavailableProducts() {
    assertThatThrownBy(() -> sharing.material(vendor, product.getId(), "en"))
        .isInstanceOfAny(ResponseStatusException.class, AccessDeniedException.class);
    assertThatThrownBy(() -> sharing.material(identity(), product.getId(), "en"))
        .isInstanceOfAny(ResponseStatusException.class, AccessDeniedException.class);
    assertThatThrownBy(() -> sharing.material(agent, product.getId(), "de"))
        .isInstanceOf(ResponseStatusException.class);
    network.configure(
        vendor,
        shop.id(),
        product.getId(),
        new AgentNetworkService.Terms(false, "FIXED", BigDecimal.ONE, null));
    assertThatThrownBy(() -> sharing.material(agent, product.getId(), "en"))
        .isInstanceOf(ResponseStatusException.class);
  }

  void configure(String kind, String value) {
    network.configure(
        vendor,
        shop.id(),
        product.getId(),
        new AgentNetworkService.Terms(true, kind, new BigDecimal(value), "Pilot terms"));
  }

  String link(Jwt who) {
    String url = network.link(who, product.getId()).url();
    return url.substring(url.lastIndexOf('/') + 1);
  }

  OrderService.OrderCreated buy(String browser, String phone, int quantity) {
    return orders.create(
        shop.slug(),
        new OrderService.CreateOrderRequest(
            "Synthetic",
            phone,
            "PICKUP",
            null,
            null,
            List.of(new OrderService.OrderLine(product.getId(), quantity)),
            null,
            method,
            null),
        browser);
  }

  CommissionService.PayoutRequest payout(CommissionService.Commission c, String value) {
    return new CommissionService.PayoutRequest(
        c.agentId(),
        List.of(c.id()),
        new BigDecimal(value),
        "MTN_MOMO",
        UUID.randomUUID().toString(),
        LocalDate.now().minusDays(1),
        UUID.randomUUID());
  }

  @Test
  void latestEligibleClickPersistsAcrossDirectAndRepeatCheckoutsButExpiresPerProduct() {
    var first = network.visit(link(rival), null);
    assertThat(first.storeSlug()).isEqualTo(shop.slug());
    String token = link(agent);
    var current = network.visit(token, first.browserToken());
    assertThat(current.browserToken()).isEqualTo(first.browserToken());
    assertThat(network.offers(agent, "Basket", "Goods", 0))
        .extracting(AgentNetworkService.Offer::productId)
        .contains(product.getId());
    assertThat(network.offers(agent, "not-found", "Goods", 0)).isEmpty();
    configure("FIXED", "100");
    network.configure(
        vendor,
        shop.id(),
        product.getId(),
        new AgentNetworkService.Terms(false, "FIXED", BigDecimal.ZERO, null));
    assertThatThrownBy(() -> network.visit(token, current.browserToken()))
        .isInstanceOf(ResponseStatusException.class);
    orders.store(shop.slug());
    var firstOrder = buy(current.browserToken(), "600000003", 2);
    buy(current.browserToken(), "600000003", 1);
    buy(null, "600000003", 1);
    buy(current.browserToken(), "+237 600 000 001", 1);
    assertThat(ledger.agentCommissions(rival, 0)).isEmpty();
    assertThat(ledger.agentCommissions(agent, 0))
        .hasSize(2)
        .allMatch(c -> "PERCENT".equals(c.kind()));
    assertThat(ledger.metrics(agent).pending()).isEqualByComparingTo("94");
    assertThat(ledger.agentPerformance(agent, 0))
        .singleElement()
        .satisfies(row -> {
          assertThat(row.attributedOrders()).isEqualTo(2);
          assertThat(row.clicks()).isOne();
          assertThat(row.measuredClicks()).isOne();
          assertThat(row.convertedClicks()).isZero();
          assertThat(row.pending()).isEqualByComparingTo("94");
        });
    orders.cancelReservation(firstOrder.trackingUrl().substring(7));
    assertThat(ledger.metrics(agent).pending()).isEqualByComparingTo("31");
    jdbc.update(
        "UPDATE referral_attribution SET expires_at=now()-interval '1 day' WHERE product_id=?",
        product.getId());
    buy(current.browserToken(), "600000003", 1);
    assertThat(ledger.metrics(agent).attributedOrders()).isEqualTo(2);
    network.purgeExpiredAttributions();
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM referral_attribution WHERE product_id=?",
                Integer.class,
                product.getId()))
        .isZero();
  }

  @Test
  void onlyCompletedVerifiedOrdersCanSettleAndRefundsPreserveOriginalAndExternalPayment() {
    configure("FIXED", "70");
    var created = buy(network.visit(link(agent), null).browserToken(), "600000003", 3);
    var pending = ledger.agentCommissions(agent, 0).getFirst();
    assertThat(pending.amount()).isEqualByComparingTo("210");
    assertThatThrownBy(() -> ledger.recordPayout(vendor, shop.id(), payout(pending, "210")))
        .isInstanceOf(ResponseStatusException.class);
    String token = created.trackingUrl().substring(7);
    var evidence = payments.submit(token, method, receipt());
    payments.review(vendor, shop.id(), evidence.id(), "VERIFIED", null);
    assertThat(ledger.metrics(agent).payable()).isZero();
    var order = orders.list(vendor, shop.id()).getFirst();
    var line = order.items().getFirst();
    orders.fulfil(vendor, shop.id(), order.id(), "READY_FOR_PICKUP");
    orders.fulfil(vendor, shop.id(), order.id(), "COMPLETED");
    assertThat(ledger.metrics(agent).payable()).isEqualByComparingTo("210");
    assertThat(ledger.vendorBalances(vendor, shop.id(), 0))
        .singleElement()
        .satisfies(row -> {
          assertThat(row.agentId()).isEqualTo(pending.agentId());
          assertThat(row.payable()).isEqualByComparingTo("210");
        });
    assertThat(ledger.payableBatch(vendor, shop.id(), pending.agentId()))
        .singleElement()
        .satisfies(row -> assertThat(row.payoutName()).isEqualTo("QA Recipient"));
    assertThat(ledger.payableBatch(vendor, shop.id(), network.agentId(rival))).isEmpty();
    assertThatThrownBy(() -> ledger.payableBatch(rival, shop.id(), pending.agentId()))
        .isInstanceOf(AccessDeniedException.class);
    // One of three units was returned. The direct refund of 150 is smaller than the unit price.
    var partial =
        new OrderRefundService.RefundRequest(
            UUID.randomUUID(), line.id(), new BigDecimal("150"), 1, "R1", "One returned unit");
    refunds.record(vendor, shop.id(), order.id(), partial);
    refunds.record(vendor, shop.id(), order.id(), partial);
    var payable = ledger.agentCommissions(agent, 0).getFirst();
    assertThat(payable.amount()).isEqualByComparingTo("140");
    assertThatThrownBy(() -> ledger.recordPayout(vendor, shop.id(), payout(payable, "141")))
        .isInstanceOf(ResponseStatusException.class);
    var req = payout(payable, "140");
    var paid = ledger.recordPayout(vendor, shop.id(), req);
    assertThat(ledger.recordPayout(vendor, shop.id(), req).id()).isEqualTo(paid.id());
    assertThat(ledger.agentPayouts(agent, 0))
        .singleElement()
        .satisfies(p -> assertThat(p.commissionIds()).containsExactly(payable.id()));
    assertThat(ledger.agentPayouts(rival, 0)).isEmpty();
    assertThat(notifications.list(agent, 0))
        .extracting(row -> row.get("destination"))
        .contains(
            "/agent?tab=activity&focus=" + payable.id(),
            "/agent?tab=activity&ledger=payouts&focus=" + paid.id());
    assertThat(ledger.agentCommissions(rival, 0, payable.id())).isEmpty();
    assertThat(ledger.agentPayouts(rival, 0, paid.id())).isEmpty();
    assertThat(ledger.vendorCommissions(vendor, shop.id(), 0).getFirst().status())
        .isEqualTo("PAID");
    assertThatThrownBy(() -> ledger.recordPayout(vendor, shop.id(), payout(payable, "140")))
        .isInstanceOf(ResponseStatusException.class);
    refunds.record(
        vendor,
        shop.id(),
        order.id(),
        new OrderRefundService.RefundRequest(
            UUID.randomUUID(),
            line.id(),
            new BigDecimal("200"),
            0,
            "R2",
            "Additional merchandise refund"));
    var adjusted = ledger.agentCommissions(agent, 0).getFirst();
    assertThat(adjusted.amount()).isEqualByComparingTo("112");
    assertThat(adjusted.status()).isEqualTo("DISPUTED");
    assertThat(adjusted.settled()).isTrue();
    assertThat(ledger.vendorBalances(vendor, shop.id(), 0))
        .singleElement()
        .satisfies(row -> {
          assertThat(row.paid()).isEqualByComparingTo("140");
          assertThat(row.disputed()).isEqualByComparingTo("112");
        });
    assertThat(ledger.agentPayouts(agent, 0).getFirst().amount()).isEqualByComparingTo("140");
    refunds.record(
        vendor,
        shop.id(),
        order.id(),
        new OrderRefundService.RefundRequest(
            UUID.randomUUID(), line.id(), new BigDecimal("400"), 2, "R3", "Remaining refund"));
    var reversed = ledger.agentCommissions(agent, 0).getFirst();
    assertThat(reversed.status()).isEqualTo("REVERSED");
    assertThat(reversed.amount()).isZero();
    assertThat(reversed.originalAmount()).isEqualByComparingTo("210");
    assertThat(ledger.metrics(agent).paid()).isEqualByComparingTo("140");
    assertThat(ledger.vendorPerformance(vendor, shop.id(), 0))
        .singleElement()
        .satisfies(row -> {
          assertThat(row.completedOrders()).isOne();
          assertThat(row.convertedClicks()).isOne();
          assertThat(row.verifiedMerchandise()).isZero();
          assertThat(row.paid()).isEqualByComparingTo("140");
          assertThat(row.payable()).isZero();
        });
    assertThat(ledger.agentHistory(agent, reversed.id(), 0))
        .extracting(CommissionService.Event::status)
        .containsExactly("REVERSED", "DISPUTED", "PAID", "PAYABLE", "PAYABLE", "PENDING");
    assertThat(ledger.vendorHistory(vendor, shop.id(), reversed.id(), 0)).hasSize(6);
  }

  @Test
  void batchSettlesSelectedEntryAmountsAndLeavesAnotherAgentUntouched() {
    String agentBrowser = network.visit(link(agent), null).browserToken();
    String rivalBrowser = network.visit(link(rival), null).browserToken();
    for (String browser : List.of(agentBrowser, rivalBrowser, agentBrowser)) {
      var placed = buy(browser, "600000003", 1);
      var evidence = payments.submit(placed.trackingUrl().substring(7), method, receipt());
      payments.review(vendor, shop.id(), evidence.id(), "VERIFIED", null);
      orders.fulfil(vendor, shop.id(), evidence.orderId(), "READY_FOR_PICKUP");
      orders.fulfil(vendor, shop.id(), evidence.orderId(), "COMPLETED");
    }

    UUID agentId = network.agentId(agent);
    var batch = ledger.payableBatch(vendor, shop.id(), agentId);
    assertThat(batch).hasSize(2).allMatch(row -> row.agentId().equals(agentId));
    assertThat(ledger.vendorCommissions(vendor, shop.id(), 0, agentId)).hasSize(2);
    var request =
        new CommissionService.PayoutRequest(
            agentId,
            batch.stream().map(CommissionService.Commission::id).toList(),
            new BigDecimal("62"),
            "MTN_MOMO",
            "BATCH-TRANSFER",
            LocalDate.now().minusDays(1),
            UUID.randomUUID());
    var receipt = ledger.recordPayout(vendor, shop.id(), request);
    assertThat(receipt.commissionIds()).hasSize(2);
    assertThat(ledger.recordPayout(vendor, shop.id(), request).id()).isEqualTo(receipt.id());
    assertThat(ledger.payableBatch(vendor, shop.id(), agentId)).isEmpty();
    assertThat(ledger.metrics(rival).payable()).isEqualByComparingTo("31");
    assertThat(ledger.agentPayouts(rival, 0)).isEmpty();
  }

  @Test
  void concurrentPayoutRequestsReturnOneReceiptWithOneSettlement() throws Exception {
    var purchase = buy(network.visit(link(agent), null).browserToken(), "600000003", 1);
    var evidence = payments.submit(purchase.trackingUrl().substring(7), method, receipt());
    payments.review(vendor, shop.id(), evidence.id(), "VERIFIED", null);
    var order = orders.list(vendor, shop.id()).getFirst();
    orders.fulfil(vendor, shop.id(), order.id(), "READY_FOR_PICKUP");
    orders.fulfil(vendor, shop.id(), order.id(), "COMPLETED");
    var commission = ledger.agentCommissions(agent, 0).getFirst();
    var receipt = payout(commission, "31");
    List<UUID> actors =
        List.of(network.userId(vendor), network.userId(agent), network.userId(rival));
    TestTransaction.flagForCommit();
    TestTransaction.end();
    try (var workers = Executors.newFixedThreadPool(2)) {
      CyclicBarrier start = new CyclicBarrier(2);
      Callable<UUID> record =
          () -> {
            start.await(15, TimeUnit.SECONDS);
            return ledger.recordPayout(vendor, shop.id(), receipt).id();
          };
      var first = workers.submit(record);
      var second = workers.submit(record);
      assertThat(first.get(30, TimeUnit.SECONDS)).isEqualTo(second.get(30, TimeUnit.SECONDS));
      assertThat(ledger.agentPayouts(agent, 0)).hasSize(1);
      assertThat(ledger.agentHistory(agent, commission.id(), 0))
          .extracting(CommissionService.Event::status)
          .containsExactly("PAID", "PAYABLE", "PENDING");
    } finally {
      // Remove only records generated by this committed concurrency fixture.
      TestTransaction.start();
      jdbc.update("delete from payout_item where business_id=?", shop.id());
      jdbc.update("delete from agent_payout where business_id=?", shop.id());
      jdbc.update("delete from commission_event where commission_id=?", commission.id());
      jdbc.update("delete from agent_commission where id=?", commission.id());
      jdbc.update("delete from referral_attribution where product_id=?", product.getId());
      jdbc.update(
          "delete from referral_daily_traffic where token in (select token from referral_link where product_id=?)",
          product.getId());
      jdbc.update("delete from referral_link where product_id=?", product.getId());
      jdbc.update("delete from product_promotion where product_id=?", product.getId());
      jdbc.update("delete from payment_review where business_id=?", shop.id());
      jdbc.update("delete from payment_submission where business_id=?", shop.id());
      jdbc.update("delete from customer_order where id=?", order.id());
      jdbc.update("delete from vendor_payment_method where business_id=?", shop.id());
      jdbc.update("delete from product where id=?", product.getId());
      jdbc.update("delete from business_membership where business_id=?", shop.id());
      jdbc.update("delete from business_account where id=?", shop.id());
      for (UUID actor : actors) {
        jdbc.update("delete from platform_audit where actor_id=?", actor);
        jdbc.update("delete from user_platform_role where user_id=?", actor);
        jdbc.update("delete from agent_profile where user_id=?", actor);
        jdbc.update("delete from user_account where id=?", actor);
      }
      TestTransaction.flagForCommit();
      TestTransaction.end();
    }
  }

  @Test
  void sameBrowserCanCarryMultipleProductsAndVendorsIndependently() {
    Jwt otherVendor = identity();
    var secondShop =
        businesses.create(
            otherVendor, new BusinessService.CreateBusinessRequest("Second " + UUID.randomUUID()));
    var other =
        products.saveAndFlush(
            new Product(
                secondShop.id(), "Q", "Bottle", null, "Goods", new BigDecimal("500"), 2, null));
    var secondItem =
        products.saveAndFlush(
            new Product(shop.id(), "X", "Tray", null, "Goods", new BigDecimal("100"), 2, null));
    var terms = new AgentNetworkService.Terms(true, "FIXED", BigDecimal.TEN, "Synthetic");
    network.configure(otherVendor, secondShop.id(), other.getId(), terms);
    network.configure(vendor, shop.id(), secondItem.getId(), terms);
    var browser = network.visit(link(agent), null).browserToken();
    var otherLink = network.link(rival, other.getId()).url();
    var itemLink = network.link(rival, secondItem.getId()).url();
    assertThat(
            network
                .visit(otherLink.substring(otherLink.lastIndexOf('/') + 1), browser)
                .browserToken())
        .isEqualTo(browser);
    network.visit(itemLink.substring(itemLink.lastIndexOf('/') + 1), browser);
    orders.create(
        shop.slug(),
        new OrderService.CreateOrderRequest(
            "Buyer",
            "600000003",
            "PICKUP",
            null,
            null,
            List.of(
                new OrderService.OrderLine(product.getId(), 1),
                new OrderService.OrderLine(secondItem.getId(), 1)),
            null,
            method,
            null),
        browser);
    UUID otherMethod =
        payments
            .saveMethod(otherVendor, secondShop.id(), "MTN_MOMO", "Other", "000000001", true)
            .id();
    orders.create(
        secondShop.slug(),
        new OrderService.CreateOrderRequest(
            "Buyer",
            "600000003",
            "PICKUP",
            null,
            null,
            List.of(new OrderService.OrderLine(other.getId(), 1)),
            null,
            otherMethod,
            null),
        browser);
    assertThat(ledger.agentCommissions(agent, 0)).hasSize(1);
    assertThat(ledger.agentCommissions(rival, 0)).hasSize(2);
    assertThat(ledger.vendorCommissions(otherVendor, secondShop.id(), 0)).hasSize(1);
    var foreignCommission = ledger.vendorCommissions(vendor, shop.id(), 0).getFirst();
    assertThatThrownBy(
            () -> ledger.vendorHistory(otherVendor, secondShop.id(), foreignCommission.id(), 0))
        .isInstanceOf(ResponseStatusException.class);
  }

  @Test
  void publicLinkSetsProtectedCookieAndProfileValidationRunsOnAuthenticatedRequests()
      throws Exception {
    String target = link(agent);
    http.perform(get("/api/v1/public/referrals/" + target))
        .andExpect(status().isSeeOther())
        .andExpect(header().string("Location", "/store/" + shop.slug() + "/p/" + product.getId()))
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(cookie().httpOnly("kb_ref", true))
        .andExpect(cookie().secure("kb_ref", true))
        .andExpect(cookie().path("kb_ref", "/api/v1/public"))
        .andExpect(cookie().maxAge("kb_ref", 2592000));
    http.perform(get("/api/v1/agent/profile")).andExpect(status().isUnauthorized());
    http.perform(
            put("/api/v1/agent/profile")
                .with(jwt().jwt(agent))
                .contentType("application/json")
                .content("{\"payoutPhone\":\"wrong\"}"))
        .andExpect(status().isBadRequest());
    http.perform(get("/api/v1/businesses/" + shop.id() + "/commissions").with(jwt().jwt(agent)))
        .andExpect(status().isForbidden());
    http.perform(get("/api/v1/agent/profile").with(jwt().jwt(agent)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.payoutPhone").value("+237600000001"));
  }

  @Test
  void loginIdentityAndSuspendedAgentAreExcludedFromNewAttribution() {
    String referral = link(agent);
    var browser = network.visit(referral, null).browserToken();
    var security = SecurityContextHolder.getContext();
    try {
      security.setAuthentication(new JwtAuthenticationToken(agent));
      buy(browser, "600000099", 1);
    } finally {
      security.setAuthentication(null);
    }
    assertThat(ledger.agentCommissions(agent, 0)).isEmpty();
    UUID id = network.userId(agent);
    jdbc.update("UPDATE user_account SET status='SUSPENDED' WHERE id=?", id);
    assertThatThrownBy(() -> network.visit(referral, browser))
        .isInstanceOf(ResponseStatusException.class);
    buy(browser, "600000099", 1);
    assertThat(ledger.vendorCommissions(vendor, shop.id(), 0)).isEmpty();
  }

  @Test
  void disputeResolutionNeedsTheOtherPartyAndKeepsDeclinedAndWithdrawnHistory() {
    buy(network.visit(link(agent), null).browserToken(), "600000003", 1);
    var c = ledger.agentCommissions(agent, 0).getFirst();
    ledger.vendorDispute(vendor, shop.id(), c.id(), "Check this commission");
    resolutions.propose(vendor, shop.id(), c.id(), "The calculation is correct");
    var p = resolutions.list(agent, null, c.id()).getFirst();
    assertThat(p.proposedStatus()).isEqualTo("PENDING");
    assertThatThrownBy(() ->
            resolutions.respond(
                vendor,
                shop.id(),
                c.id(),
                p.id(),
                new CommissionResolutionService.Decision("ACCEPTED", "")))
        .isInstanceOf(AccessDeniedException.class);
    assertThatThrownBy(() -> resolutions.list(rival, null, c.id()))
        .isInstanceOf(ResponseStatusException.class);
    assertThatThrownBy(() -> resolutions.propose(rival, shop.id(), c.id(), "Foreign owner"))
        .isInstanceOf(AccessDeniedException.class);
    assertThatThrownBy(() ->
            resolutions.respond(
                agent,
                null,
                c.id(),
                p.id(),
                new CommissionResolutionService.Decision("DECLINED", "")))
        .isInstanceOf(ResponseStatusException.class);
    resolutions.respond(
        agent,
        null,
        c.id(),
        p.id(),
        new CommissionResolutionService.Decision("DECLINED", "Please check again"));
    assertThat(ledger.agentCommissions(agent, 0).getFirst().status()).isEqualTo("DISPUTED");
    assertThat(resolutions.list(agent, null, c.id()).getFirst().responseReason())
        .isEqualTo("Please check again");
    resolutions.propose(agent, null, c.id(), "Please close after our discussion");
    var withdrawn =
        resolutions.list(agent, null, c.id()).stream()
            .filter(r -> r.status().equals("PENDING"))
            .findFirst()
            .orElseThrow();
    resolutions.respond(
        agent,
        null,
        c.id(),
        withdrawn.id(),
        new CommissionResolutionService.Decision("WITHDRAWN", ""));
    assertThat(resolutions.list(agent, null, c.id()))
        .extracting(CommissionResolutionService.Resolution::status)
        .containsExactlyInAnyOrder("DECLINED", "WITHDRAWN");
    resolutions.propose(agent, null, c.id(), "Calculation agreed");
    var accepted =
        resolutions.list(agent, null, c.id()).stream()
            .filter(r -> r.status().equals("PENDING"))
            .findFirst()
            .orElseThrow();
    resolutions.respond(
        vendor,
        shop.id(),
        c.id(),
        accepted.id(),
        new CommissionResolutionService.Decision("ACCEPTED", ""));
    assertThat(ledger.agentCommissions(agent, 0).getFirst().status()).isEqualTo("PENDING");
    assertThatThrownBy(() ->
            resolutions.respond(
                vendor,
                shop.id(),
                c.id(),
                accepted.id(),
                new CommissionResolutionService.Decision("ACCEPTED", "")))
        .isInstanceOf(ResponseStatusException.class);
    assertThat(notifications.list(vendor, 0))
        .extracting(n -> n.get("kind"))
        .contains("COMMISSION_RESOLUTION_PROPOSED");
    assertThat(notifications.list(agent, 0))
        .extracting(n -> n.get("kind"))
        .contains("COMMISSION_RESOLUTION_PROPOSED");
  }

  @Test
  void staleResolutionCannotOverrideRefundsOrModifyRecordedPayouts() {
    configure("FIXED", "70");
    var created = buy(network.visit(link(agent), null).browserToken(), "600000003", 2);
    var evidence = payments.submit(created.trackingUrl().substring(7), method, receipt());
    payments.review(vendor, shop.id(), evidence.id(), "VERIFIED", null);
    var order = orders.list(vendor, shop.id()).getFirst();
    orders.fulfil(vendor, shop.id(), order.id(), "READY_FOR_PICKUP");
    orders.fulfil(vendor, shop.id(), order.id(), "COMPLETED");
    var c = ledger.agentCommissions(agent, 0).getFirst();
    var payout = ledger.recordPayout(vendor, shop.id(), payout(c, "140"));
    ledger.vendorDispute(vendor, shop.id(), c.id(), "Reconcile recorded payout");
    resolutions.propose(vendor, shop.id(), c.id(), "Transfer received");
    var original = resolutions.list(agent, null, c.id()).getFirst();
    refunds.record(
        vendor,
        shop.id(),
        order.id(),
        new OrderRefundService.RefundRequest(
            UUID.randomUUID(),
            order.items().getFirst().id(),
            new BigDecimal("100"),
            0,
            "R-STALE",
            "Partial refund"));
    assertThat(resolutions.list(agent, null, c.id()).getFirst().stale()).isTrue();
    assertThatThrownBy(() ->
            resolutions.respond(
                agent,
                null,
                c.id(),
                original.id(),
                new CommissionResolutionService.Decision("ACCEPTED", "")))
        .isInstanceOf(ResponseStatusException.class);
    resolutions.propose(agent, null, c.id(), "Agreed after partial refund");
    var current =
        resolutions.list(agent, null, c.id()).stream()
            .filter(r -> r.status().equals("PENDING"))
            .findFirst()
            .orElseThrow();
    assertThat(current.amount()).isEqualByComparingTo("112");
    assertThat(current.proposedStatus()).isEqualTo("PAID");
    resolutions.respond(
        vendor,
        shop.id(),
        c.id(),
        current.id(),
        new CommissionResolutionService.Decision("ACCEPTED", ""));
    var resolved = ledger.agentCommissions(agent, 0).getFirst();
    assertThat(resolved.status()).isEqualTo("PAID");
    assertThat(resolved.settled()).isTrue();
    assertThat(ledger.agentPayouts(agent, 0).getFirst().id()).isEqualTo(payout.id());
    assertThat(ledger.agentPayouts(agent, 0).getFirst().amount()).isEqualByComparingTo("140");
    assertThatThrownBy(() -> ledger.recordPayout(vendor, shop.id(), payout(resolved, "112")))
        .isInstanceOf(ResponseStatusException.class);
  }

  @Test
  void excessTermsForeignMerchantMembershipAndDisputeGuards() throws Exception {
    assertThatThrownBy(() -> configure("PERCENT", "101"))
        .isInstanceOf(ResponseStatusException.class);
    assertThatThrownBy(() -> configure("FIXED", "251")).isInstanceOf(ResponseStatusException.class);
    assertThatThrownBy(() ->
            network.configure(
                rival,
                shop.id(),
                product.getId(),
                new AgentNetworkService.Terms(true, "FIXED", BigDecimal.ONE, "")))
        .isInstanceOf(AccessDeniedException.class);
    assertThat(network.profile(vendor).canEnroll()).isFalse();
    assertThatThrownBy(() ->
            network.enroll(
                vendor, new AgentNetworkService.ProfileUpdate("600000004", "QA Recipient")))
        .isInstanceOf(AccessDeniedException.class);
    assertThatThrownBy(() ->
            businesses.create(agent, new BusinessService.CreateBusinessRequest("Agent business")))
        .isInstanceOf(AccessDeniedException.class);
    var visit = network.visit(link(agent), "a".repeat(43));
    assertThat(visit.browserToken()).isNotEqualTo("a".repeat(43));
    buy(visit.browserToken(), "600000003", 1);
    var commission = ledger.agentCommissions(agent, 0).getFirst();
    assertThatThrownBy(() -> ledger.dispute(rival, commission.id(), "Incorrect"))
        .isInstanceOf(ResponseStatusException.class);
    ledger.dispute(agent, commission.id(), "Please check");
    assertThat(notifications.list(vendor, 0))
        .extracting(row -> row.get("destination"))
        .contains("/workspace/commissions?business=" + shop.id() + "&focus=" + commission.id());
    assertThat(ledger.agentCommissions(agent, 0).getFirst().status()).isEqualTo("DISPUTED");
    jdbc.update(
        "INSERT INTO user_platform_role(id,user_id,role) VALUES(gen_random_uuid(),?,'PLATFORM_ADMIN')",
        network.userId(vendor));
    assertThat(ledger.adminHistory(vendor, commission.id(), 0).getFirst().reason())
        .isEqualTo("Please check");
    http.perform(
            put("/api/v1/admin/commissions/" + commission.id() + "/resolution")
                .with(jwt().jwt(vendor))
                .contentType("application/json")
                .content("{\"reason\":\"Platform must not intervene\"}"))
        .andExpect(status().isNotFound());
    resolutions.propose(vendor, shop.id(), commission.id(), "Verified outstanding order");
    var proposal = resolutions.list(agent, null, commission.id()).getFirst();
    resolutions.respond(
        agent,
        null,
        commission.id(),
        proposal.id(),
        new CommissionResolutionService.Decision("ACCEPTED", "Agreed"));
    assertThat(ledger.agentCommissions(agent, 0).getFirst().status()).isEqualTo("PENDING");
    ledger.vendorDispute(vendor, shop.id(), commission.id(), "Reconcile transfer");
    assertThat(ledger.agentHistory(agent, commission.id(), 0).getFirst().reason())
        .isEqualTo("Reconcile transfer");
    network.enroll(agent, new AgentNetworkService.ProfileUpdate("600000009", "QA Recipient"));
    assertThat(
            jdbc.queryForObject(
                "SELECT new_value FROM platform_audit WHERE target_id=? AND action='AGENT_PAYOUT_CONTACT'",
                String.class,
                network.userId(agent)))
        .isEqualTo("UPDATED");
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM platform_audit WHERE target_id=? AND action='PRODUCT_PROMOTION'",
                Integer.class,
                product.getId()))
        .isOne();
  }
}
