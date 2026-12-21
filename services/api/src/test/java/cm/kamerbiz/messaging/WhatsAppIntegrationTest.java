package cm.kamerbiz.messaging;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import cm.kamerbiz.business.*;
import cm.kamerbiz.orders.OrderWhatsAppController;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@Transactional
class WhatsAppIntegrationTest {
  @Autowired JdbcTemplate db;
  @Autowired BusinessMembershipAuthorizationService auth;
  @Autowired BusinessService businesses;
  @Autowired PlatformTransactionManager transactions;
  @Autowired jakarta.persistence.EntityManager entities;
  WhatsAppGateway gateway;
  WhatsAppService service;
  WhatsAppController controller;
  Jwt owner;
  UUID shop;

  @BeforeEach
  void setup() throws Exception {
    owner =
        Jwt.withTokenValue("synthetic")
            .header("alg", "none")
            .issuer("https://wa.test")
            .subject(UUID.randomUUID().toString())
            .build();
    shop =
        businesses
            .create(owner, new BusinessService.CreateBusinessRequest("WhatsApp fixture"))
            .id();
    entities.flush();
    gateway = mock(WhatsAppGateway.class);
    when(gateway.configured()).thenReturn(true);
    when(gateway.verify(
            anyString(), anyString(), anyString(), anyString(), anyString(), anyString()))
        .thenReturn(
            new WhatsAppGateway.Verified(
                "+237677000123", "Order {{1}} {{2}} {{3}} {{4}} {{5}}", "Hi {{1}} from {{2}}"));
    when(gateway.encrypt(anyString())).thenReturn("encrypted-fixture");
    when(gateway.send(
            anyString(), anyString(), anyString(), anyString(), anyString(), anyList(), any()))
        .thenReturn("wamid-" + shop);
    service = new WhatsAppService(db, gateway, transactions, "https://shop.test", true);
    controller = new WhatsAppController(db, auth, service, gateway);
    db.update("update whatsapp_message set status='CANCELLED' where status='QUEUED'");
    controller.connect(
        owner,
        shop,
        new WhatsAppController.Connection(
            "123456", "234567", "test-secret", "order_summary", "customer_checkin", "en"));
    controller.automation(owner, shop, new WhatsAppController.Automation(true, true));
  }

  UUID order() {
    return db.queryForObject(
        """
        insert into customer_order(id,business_id,reference,tracking_token_hash,customer_name,phone,fulfilment_method,total_amount)
        values(gen_random_uuid(),?,left(gen_random_uuid()::text,32),?,'Customer','677000123','PICKUP',1500) returning id
        """,
        UUID.class,
        shop,
        java.util.HexFormat.of().formatHex(digest("private")));
  }

  byte[] digest(String value) {
    try {
      return java.security.MessageDigest.getInstance("SHA-256")
          .digest(value.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    } catch (Exception e) {
      throw new RuntimeException(e);
    }
  }

  @Test
  void followUpDispatchRechecksConsentAndRecordsContactOnlyOnDelivery() throws Exception {
    UUID order = order();
    db.update(
        "update customer_order set order_status='COMPLETED',payment_status='VERIFIED',updated_at=now()-interval '40 days' where id=?",
        order);
    var customer =
        db.queryForMap("select customer_id,phone from crm_customer where business_id=?", shop);
    db.update(
        "insert into customer_contact_preference(business_id,phone,customer_id,allowed,source,actor_id) select ?,?,?,true,'In-store consent',user_id from business_membership where business_id=? and role='OWNER'",
        shop,
        customer.get("phone"),
        customer.get("customer_id"),
        shop);
    UUID job =
        db.queryForObject(
            "insert into whatsapp_message(business_id,customer_id,phone,kind,dedup_key,status) values(?,?,?,'FOLLOW_UP',?,'SENDING') returning id",
            UUID.class,
            shop,
            customer.get("customer_id"),
            customer.get("phone"),
            UUID.randomUUID().toString());
    service.dispatch(db.queryForMap("select * from whatsapp_message where id=?", job));
    verify(gateway)
        .send(
            eq("123456"),
            anyString(),
            eq("237677000123"),
            eq("customer_checkin"),
            eq("en"),
            eq(List.of("Customer", "WhatsApp fixture")),
            eq(job));
    assertThat(
            db.queryForObject(
                "select count(*) from customer_follow_up where business_id=?", Integer.class, shop))
        .isZero();
    when(gateway.appSecret()).thenReturn("synthetic-app-secret");
    var payload =
        Map.of(
            "entry",
            List.of(
                Map.of(
                    "changes",
                    List.of(
                        Map.of(
                            "value",
                            Map.of(
                                "metadata",
                                Map.of("phone_number_id", "123456"),
                                "statuses",
                                List.of(Map.of("id", "wamid-" + shop, "status", "delivered"))))))));
    byte[] body = new ObjectMapper().writeValueAsBytes(payload);
    var webhook = new WhatsAppWebhook(gateway, db, service);
    webhook.receive(body, signature(body));
    webhook.receive(body, signature(body));
    assertThat(
            db.queryForObject(
                "select count(*) from customer_follow_up where business_id=?", Integer.class, shop))
        .isEqualTo(1);
    db.update("update customer_contact_preference set allowed=false where business_id=?", shop);
    UUID cancelled =
        db.queryForObject(
            "insert into whatsapp_message(business_id,customer_id,phone,kind,dedup_key,status) values(?,?,?,'FOLLOW_UP',?,'SENDING') returning id",
            UUID.class,
            shop,
            customer.get("customer_id"),
            customer.get("phone"),
            UUID.randomUUID().toString());
    service.dispatch(db.queryForMap("select * from whatsapp_message where id=?", cancelled));
    assertThat(
            db.queryForObject(
                "select status from whatsapp_message where id=?", String.class, cancelled))
        .isEqualTo("CANCELLED");
  }

  @Test
  void consentQueuesOneSummaryWithReadOnlyLinkAndSafeHistory() throws Exception {
    UUID order = order();
    var checkout = new OrderWhatsAppController(db, service);
    checkout.consent("private");
    checkout.consent("private");
    assertThat(
            db.queryForObject(
                "select count(*) from whatsapp_message where business_id=?", Integer.class, shop))
        .isEqualTo(1);
    service.tick();
    service.tick();
    verify(gateway, times(1))
        .send(
            eq("123456"),
            eq("encrypted-fixture"),
            eq("237677000123"),
            eq("order_summary"),
            eq("en"),
            argThat(values -> values.getLast().startsWith("https://shop.test/order-status/")),
            any());
    assertThat(controller.history(owner, shop, 0).toString())
        .doesNotContain("test-secret", "encrypted-fixture");
    controller.disconnect(owner, shop);
    assertThat(checkout.available("private")).isFalse();
  }

  @Test
  void ambiguousResponseIsNeverAutomaticallyRetried() throws Exception {
    order();
    new OrderWhatsAppController(db, service).consent("private");
    when(gateway.send(
            anyString(), anyString(), anyString(), anyString(), anyString(), anyList(), any()))
        .thenThrow(new java.io.IOException());
    service.tick();
    service.tick();
    assertThat(
            db.queryForObject(
                "select status from whatsapp_message where business_id=?", String.class, shop))
        .isEqualTo("UNKNOWN");
    verify(gateway, times(1))
        .send(anyString(), anyString(), anyString(), anyString(), anyString(), anyList(), any());
  }

  @Test
  void pausingCancelsQueuedWorkAndRolesAreEnforced() {
    order();
    new OrderWhatsAppController(db, service).consent("private");
    controller.automation(owner, shop, new WhatsAppController.Automation(false, false));
    service.tick();
    assertThat(
            db.queryForObject(
                "select status from whatsapp_message where business_id=?", String.class, shop))
        .isEqualTo("CANCELLED");
    verifyNoInteractionsAfterSetup();
    controller.automation(owner, shop, new WhatsAppController.Automation(true, false));
    new OrderWhatsAppController(db, service).consent("private");
    service.tick();
    assertThat(
            db.queryForObject(
                "select status from whatsapp_message where business_id=?", String.class, shop))
        .isEqualTo("SENT");
    var outsider =
        Jwt.withTokenValue("other")
            .header("alg", "none")
            .issuer("https://wa.test")
            .subject("other")
            .build();
    assertThatThrownBy(() -> controller.settings(outsider, shop))
        .isInstanceOf(AccessDeniedException.class);
  }

  void verifyNoInteractionsAfterSetup() {
    try {
      verify(gateway, never())
          .send(anyString(), anyString(), anyString(), anyString(), anyString(), anyList(), any());
    } catch (Exception e) {
      throw new RuntimeException(e);
    }
  }

  @Test
  void signedDeliveryUpdatesAreMonotonicAndStopCancelsMarketing() throws Exception {
    UUID order = order();
    new OrderWhatsAppController(db, service).consent("private");
    service.tick();
    when(gateway.appSecret()).thenReturn("synthetic-app-secret");
    var webhook = new WhatsAppWebhook(gateway, db, service);
    String provider = "wamid-" + shop;
    for (String state : List.of("delivered", "sent", "read", "delivered")) {
      var payload =
          Map.of(
              "entry",
              List.of(
                  Map.of(
                      "changes",
                      List.of(
                          Map.of(
                              "value",
                              Map.of(
                                  "metadata",
                                  Map.of("phone_number_id", "123456"),
                                  "statuses",
                                  List.of(Map.of("id", provider, "status", state))))))));
      byte[] body = new ObjectMapper().writeValueAsBytes(payload);
      webhook.receive(body, signature(body));
    }
    assertThat(
            db.queryForObject(
                "select status from whatsapp_message where business_id=?", String.class, shop))
        .isEqualTo("READ");
    var payload =
        Map.of(
            "entry",
            List.of(
                Map.of(
                    "changes",
                    List.of(
                        Map.of(
                            "value",
                            Map.of(
                                "metadata",
                                Map.of("phone_number_id", "123456"),
                                "messages",
                                List.of(
                                    Map.of(
                                        "id",
                                        "inbound-" + shop,
                                        "from",
                                        "237677000123",
                                        "text",
                                        Map.of("body", "STOP")))))))));
    byte[] body = new ObjectMapper().writeValueAsBytes(payload);
    assertThatThrownBy(() -> webhook.receive(body, "sha256=" + "0".repeat(64)))
        .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
    webhook.receive(body, signature(body));
    webhook.receive(body, signature(body));
    assertThat(
            db.queryForObject(
                "select allowed from customer_contact_preference where business_id=?",
                Boolean.class,
                shop))
        .isFalse();
    assertThat(
            db.queryForObject(
                "select count(*) from whatsapp_inbound_event where provider_id=?",
                Integer.class,
                "inbound-" + shop))
        .isEqualTo(1);
  }

  String signature(byte[] body) throws Exception {
    var mac = javax.crypto.Mac.getInstance("HmacSHA256");
    mac.init(new javax.crypto.spec.SecretKeySpec("synthetic-app-secret".getBytes(), "HmacSHA256"));
    return "sha256=" + HexFormat.of().formatHex(mac.doFinal(body));
  }
}
