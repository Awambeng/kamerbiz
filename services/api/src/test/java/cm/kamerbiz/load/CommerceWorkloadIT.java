package cm.kamerbiz.load;

import static org.assertj.core.api.Assertions.assertThat;

import cm.kamerbiz.agents.AgentNetworkService;
import cm.kamerbiz.agents.CommissionService;
import cm.kamerbiz.business.BusinessService;
import cm.kamerbiz.catalog.Product;
import cm.kamerbiz.catalog.ProductRepository;
import cm.kamerbiz.orders.OrderService;
import cm.kamerbiz.orders.PaymentService;
import cm.kamerbiz.orders.VendorSalesReport;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.security.oauth2.jwt.Jwt;
import tools.jackson.databind.ObjectMapper;

/**
 * Explicit workload against a disposable database and evidence bucket. See the performance guide.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class CommerceWorkloadIT {
  private static final int WORKERS = 4;
  private static final int PER_WORKER = 8;
  private final Map<String, List<Long>> timings = new ConcurrentHashMap<>();
  private final HttpClient http =
      HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
  @Autowired BusinessService businesses;
  @Autowired ProductRepository products;
  @Autowired OrderService orders;
  @Autowired PaymentService payments;
  @Autowired VendorSalesReport reports;
  @Autowired AgentNetworkService agents;
  @Autowired CommissionService commissions;
  @Autowired ObjectMapper mapper;
  @LocalServerPort int port;

  @Test
  void concurrentShoppingAndSettlement() throws Exception {
    Jwt vendor = identity();
    Jwt agent = identity();
    var business =
        businesses.create(
            vendor, new BusinessService.CreateBusinessRequest("Load " + UUID.randomUUID()));
    agents.enroll(agent, new AgentNetworkService.ProfileUpdate("+237600000001", "QA Recipient"));
    var method =
        payments.saveMethod(
            vendor, business.id(), "MTN_MOMO", "Synthetic vendor", "000000000", true);
    var price = new BigDecimal("2500");
    List<Product> catalogue = new ArrayList<>();
    for (int i = 0; i < 24; i++)
      catalogue.add(
          new Product(business.id(), "SKU-" + i, "Fixture " + i, null, "Sample", price, 100, null));
    Product item = products.saveAllAndFlush(catalogue).getFirst();
    agents.configure(
        vendor,
        business.id(),
        item.getId(),
        new AgentNetworkService.Terms(true, "PERCENT", BigDecimal.TEN, ""));
    String link = agents.link(agent, item.getId()).url();
    String store = "/api/v1/public/stores/" + business.slug();
    byte[] receipt = receipt();
    byte[] evidenceBody = multipartBody(receipt, method.id());
    var checkoutTemplate =
        mapper.valueToTree(
            Map.of(
                "customerName",
                "Synthetic shopper",
                "phone",
                "000000000",
                "fulfilmentMethod",
                "PICKUP",
                "paymentMethodId",
                method.id(),
                "items",
                List.of(Map.of("productId", item.getId(), "quantity", 1))));
    assertThat(send(HttpRequest.newBuilder(uri(store)).GET().build(), 200).body())
        .contains("Fixture 23");
    long wall = System.nanoTime();
    try (var executor = Executors.newFixedThreadPool(WORKERS)) {
      var start = new CyclicBarrier(WORKERS);
      List<Future<Void>> tasks = new ArrayList<>();
      for (int worker = 0; worker < WORKERS; worker++) {
        tasks.add(
            executor.submit(() -> {
              start.await(20, TimeUnit.SECONDS);
              for (int n = 0; n < PER_WORKER; n++) {
                time(
                    "storefront_http",
                    () -> send(HttpRequest.newBuilder(uri(store)).GET().build(), 200));
                time("agent_search_service", () -> agents.offers(agent, "Fixture", "Sample", 0));
                var referral =
                    time(
                        "referral_http",
                        () -> send(HttpRequest.newBuilder(uri(link)).GET().build(), 303));
                String cookie =
                    referral.headers().firstValue("set-cookie").orElseThrow().split(";", 2)[0];
                var body = (tools.jackson.databind.node.ObjectNode) checkoutTemplate.deepCopy();
                body.put(
                    "checkoutToken",
                    (UUID.randomUUID().toString() + UUID.randomUUID()).replace("-", ""));
                String checkout = mapper.writeValueAsString(body);
                var placed =
                    time(
                        "attributed_checkout_http",
                        () ->
                            send(
                                HttpRequest.newBuilder(uri(store + "/orders"))
                                    .header("Cookie", cookie)
                                    .header("Content-Type", "application/json")
                                    .POST(HttpRequest.BodyPublishers.ofString(checkout))
                                    .build(),
                                201));
                String token =
                    mapper
                        .readTree(placed.body())
                        .get("trackingUrl")
                        .asText()
                        .substring("/track/".length());
                var evidence =
                    time(
                        "receipt_upload_http",
                        () ->
                            send(
                                HttpRequest.newBuilder(
                                        uri("/api/v1/public/orders/track/" + token + "/payments"))
                                    .header(
                                        "Content-Type", "multipart/form-data; boundary=kb-evidence")
                                    .POST(HttpRequest.BodyPublishers.ofByteArray(evidenceBody))
                                    .build(),
                                200));
                var submission = mapper.readTree(evidence.body());
                UUID submissionId = UUID.fromString(submission.get("id").asText());
                UUID orderId = UUID.fromString(submission.get("orderId").asText());
                time(
                    "review_service",
                    () -> payments.review(vendor, business.id(), submissionId, "VERIFIED", null));
                time(
                    "ready_service",
                    () -> orders.fulfil(vendor, business.id(), orderId, "READY_FOR_PICKUP"));
                time(
                    "complete_commission_service",
                    () -> orders.fulfil(vendor, business.id(), orderId, "COMPLETED"));
                time("vendor_summary_service", () -> reports.summary(vendor, business.id()));
                time("agent_metrics_service", () -> commissions.metrics(agent));
              }
              return null;
            }));
      }
      for (var task : tasks) task.get(240, TimeUnit.SECONDS);
    }
    double seconds = (System.nanoTime() - wall) / 1_000_000_000d;
    int count = WORKERS * PER_WORKER;
    assertThat(products.findById(item.getId()).orElseThrow().getStockQuantity())
        .isEqualTo(100 - count);
    assertThat(reports.summary(vendor, business.id()).completedCount()).isEqualTo(count);
    assertThat(payments.page(vendor, business.id(), 0).entries())
        .hasSize(25)
        .allMatch(PaymentService.PaymentSubmissionView::duplicateEvidence);
    assertThat(payments.page(vendor, business.id(), 1).entries()).hasSize(count - 25);
    assertThat(orders.page(vendor, business.id(), 0).hasNext()).isTrue();
    assertThat(orders.page(vendor, business.id(), 1).hasNext()).isFalse();
    var olderOrder = orders.page(vendor, business.id(), 1).entries().getFirst();
    var olderPayment = payments.page(vendor, business.id(), 1).entries().getFirst();
    assertThat(
            orders
                .page(
                    vendor,
                    business.id(),
                    0,
                    null,
                    olderOrder.reference().toLowerCase(Locale.ROOT),
                    "COMPLETED")
                .entries())
        .extracting(OrderService.VendorOrderResponse::id)
        .containsExactly(olderOrder.id());
    assertThat(
            payments
                .page(vendor, business.id(), 0, null, olderPayment.orderReference(), "VERIFIED")
                .entries())
        .extracting(PaymentService.PaymentSubmissionView::id)
        .containsExactly(olderPayment.id());
    assertThat(
            payments
                .page(vendor, business.id(), 0, null, olderPayment.orderReference(), "REJECTED")
                .entries())
        .isEmpty();
    assertThat(commissions.metrics(agent).payable())
        .isEqualByComparingTo(BigDecimal.valueOf(250L * count));
    System.out.printf(
        Locale.ROOT,
        "KAMERBIZ_LOAD orders=%d workers=%d receipt_bytes=%d elapsed_seconds=%.3f journeys_per_second=%.3f%n",
        count,
        WORKERS,
        receipt.length,
        seconds,
        count / seconds);
    timings.entrySet().stream()
        .sorted(Map.Entry.comparingByKey())
        .forEach(entry -> {
          Long[] ns = entry.getValue().toArray(Long[]::new);
          Arrays.sort(ns);
          assertThat(ns.length).isEqualTo(count);
          System.out.printf(
              Locale.ROOT,
              "KAMERBIZ_LOAD %-28s n=%d p50_ms=%.2f p95_ms=%.2f max_ms=%.2f%n",
              entry.getKey(),
              ns.length,
              ns[(int) Math.ceil(ns.length * .5) - 1] / 1e6,
              ns[(int) Math.ceil(ns.length * .95) - 1] / 1e6,
              ns[ns.length - 1] / 1e6);
        });
  }

  private Jwt identity() {
    return Jwt.withTokenValue("synthetic")
        .header("alg", "none")
        .issuer("https://example.test/synthetic")
        .subject(UUID.randomUUID().toString())
        .build();
  }

  private URI uri(String path) {
    return URI.create("http://127.0.0.1:" + port + path);
  }

  private <T> T time(String name, Supplier<T> operation) {
    long start = System.nanoTime();
    T result = operation.get();
    timings
        .computeIfAbsent(name, k -> Collections.synchronizedList(new ArrayList<>()))
        .add(System.nanoTime() - start);
    return result;
  }

  private HttpResponse<String> send(HttpRequest request, int status) {
    try {
      var response = http.send(request, HttpResponse.BodyHandlers.ofString());
      assertThat(response.statusCode()).as("%s status", request.method()).isEqualTo(status);
      return response;
    } catch (java.io.IOException ex) {
      throw new java.io.UncheckedIOException(ex);
    } catch (InterruptedException ex) {
      Thread.currentThread().interrupt();
      throw new IllegalStateException(ex);
    }
  }

  private byte[] receipt() throws java.io.IOException {
    BufferedImage image = new BufferedImage(640, 480, BufferedImage.TYPE_INT_RGB);
    Random noise = new Random(4201);
    for (int y = 0; y < image.getHeight(); y++)
      for (int x = 0; x < image.getWidth(); x++) image.setRGB(x, y, noise.nextInt());
    var out = new ByteArrayOutputStream();
    ImageIO.write(image, "jpeg", out);
    return out.toByteArray();
  }

  private byte[] multipartBody(byte[] payload, UUID method) throws java.io.IOException {
    var out = new ByteArrayOutputStream();
    String header =
        "--kb-evidence\r\nContent-Disposition: form-data; name=\"paymentMethodId\"\r\n\r\n"
            + method
            + "\r\n--kb-evidence\r\nContent-Disposition: form-data; name=\"evidence\"; filename=\"sample.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n";
    out.write(header.getBytes(StandardCharsets.US_ASCII));
    out.write(payload);
    out.write("\r\n--kb-evidence--\r\n".getBytes(StandardCharsets.US_ASCII));
    return out.toByteArray();
  }
}
