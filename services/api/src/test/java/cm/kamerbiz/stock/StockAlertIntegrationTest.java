package cm.kamerbiz.stock;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import cm.kamerbiz.business.BusinessService;
import cm.kamerbiz.catalog.Product;
import cm.kamerbiz.catalog.ProductRepository;
import cm.kamerbiz.identity.NotificationMailer;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest(
    properties = {
      "app.notifications.email-enabled=true",
      "app.stock-alerts.initial-delay-ms=600000",
      "management.health.mail.enabled=false"
    })
@AutoConfigureMockMvc
@Transactional
@RecordApplicationEvents
class StockAlertIntegrationTest {
  @Autowired StockAlertService alerts;
  @Autowired StockAlertWorker worker;
  @Autowired StockAlertMailer confirmationMailer;
  @Autowired BusinessService businesses;
  @Autowired ProductRepository products;
  @Autowired JdbcTemplate db;
  @Autowired MockMvc http;
  @Autowired ApplicationEvents events;
  @MockitoBean JavaMailSender mail;
  @MockitoBean NotificationMailer notificationWorker;
  BusinessService.BusinessResponse shop;
  Product product;
  Jwt vendor;

  @BeforeEach
  void setup() {
    vendor =
        Jwt.withTokenValue("synthetic")
            .header("alg", "none")
            .issuer("http://stock.test")
            .subject(UUID.randomUUID().toString())
            .build();
    shop =
        businesses.create(
            vendor, new BusinessService.CreateBusinessRequest("Stock " + UUID.randomUUID()));
    product =
        products.saveAndFlush(
            new Product(
                shop.id(), "STOCK", "Test basket", null, "Goods", new BigDecimal("250"), 0, null));
  }

  String email() {
    return "stock-" + UUID.randomUUID() + "@example.invalid";
  }

  String request(String email) {
    alerts.subscribe(
        shop.slug(), product.getId(), new StockAlertService.Subscribe(email, "en", true));
    return events.stream(StockAlertService.Confirmation.class)
        .reduce((a, b) -> b)
        .orElseThrow()
        .token();
  }

  void restock() {
    db.update("UPDATE product SET stock_quantity=5 WHERE id=?", product.getId());
  }

  UUID subscription() {
    return db.queryForObject(
        "SELECT id FROM stock_alert_subscription WHERE product_id=?", UUID.class, product.getId());
  }

  @Test
  void explicitConsentAndEmailValidationAreRequired() throws Exception {
    String path =
        "/api/v1/public/stores/" + shop.slug() + "/products/" + product.getId() + "/stock-alerts";
    for (String payload :
        List.of(
            "{}",
            "{\"email\":\"bad\",\"language\":\"en\",\"consent\":true}",
            "{\"email\":\"fiction@example.invalid\",\"language\":\"en\",\"consent\":false}")) {
      http.perform(post(path).contentType("application/json").content(payload))
          .andExpect(status().isBadRequest());
    }
    http.perform(
            post(path)
                .contentType("application/json")
                .content(
                    "{\"email\":\"fiction@example.invalid\",\"language\":\"fr\",\"consent\":true}"))
        .andExpect(status().isAccepted())
        .andExpect(header().string("Cache-Control", "no-store"));
  }

  @Test
  void openingLinkDoesNotConfirmAndRawTokensAreNotStored() throws Exception {
    String address = email(), token = request(address);
    assertThat(alerts.view(token).status()).isEqualTo("PENDING");
    assertThat(alerts.view(token).canConfirm()).isTrue();
    http.perform(get("/api/v1/public/stock-alerts/" + token))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(
            content()
                .string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString(address))));
    assertThat(
            db.queryForObject(
                "SELECT confirmation_hash FROM stock_alert_subscription WHERE id=?",
                String.class,
                subscription()))
        .isEqualTo(StockAlertService.hash(token))
        .isNotEqualTo(token);
    restock();
    worker.deliverNext();
    verifyNoInteractions(mail);
    assertThat(alerts.confirm(token).status()).isEqualTo("ACTIVE");
    assertThat(alerts.confirm(token).status()).isEqualTo("ACTIVE");
    worker.deliverNext();
    worker.deliverNext();
    verify(mail, times(1)).send(any(SimpleMailMessage.class));
    assertThat(alerts.view(token).status()).isEqualTo("SENT");
  }

  @Test
  void duplicateAndRateLimitedRequestsHaveNoAdditionalConfirmation() {
    String address = email(), first = request(address);
    long count = events.stream(StockAlertService.Confirmation.class).count();
    alerts.subscribe(
        shop.slug(),
        product.getId(),
        new StockAlertService.Subscribe(address.toUpperCase(), "fr", true));
    assertThat(events.stream(StockAlertService.Confirmation.class).count()).isEqualTo(count);
    assertThat(alerts.view(first).status()).isEqualTo("PENDING");
    db.update(
        "UPDATE stock_alert_confirmation_request SET requested_at=now()-interval '16 minutes' WHERE email_hash=?",
        StockAlertService.hash(address));
    String next = request(address);
    assertThat(next).isNotEqualTo(first);
    assertThatThrownBy(() -> alerts.view(first)).isInstanceOf(ResponseStatusException.class);
    assertThat(
            db.queryForObject(
                "SELECT count(*) FROM stock_alert_subscription WHERE product_id=?",
                Integer.class,
                product.getId()))
        .isEqualTo(1);
    alerts.confirm(next);
    assertThat(request(address)).isEqualTo(next);
  }

  @Test
  void confirmationExpiryCannotBeBypassedAndCancellationCannotBeReactivated() {
    String token = request(email());
    db.update(
        "UPDATE stock_alert_subscription SET confirmation_expires_at=now()-interval '1 second' WHERE id=?",
        subscription());
    assertThat(alerts.view(token).status()).isEqualTo("EXPIRED");
    assertThatThrownBy(() -> alerts.confirm(token)).isInstanceOf(ResponseStatusException.class);
    alerts.unsubscribe(token);
    alerts.unsubscribe(token);
    assertThatThrownBy(() -> alerts.confirm(token)).isInstanceOf(ResponseStatusException.class);
    restock();
    worker.deliverNext();
    verifyNoInteractions(mail);
  }

  @Test
  void everyIssuedUnsubscribeLinkWorksAcrossUncertainDeliveryAndResubscription() {
    String token = request(email());
    alerts.confirm(token);
    restock();
    doThrow(new MailSendException("synthetic"))
        .doNothing()
        .when(mail)
        .send(any(SimpleMailMessage.class));
    worker.deliverNext();
    db.update("UPDATE stock_alert_subscription SET next_attempt=now() WHERE id=?", subscription());
    worker.deliverNext();
    ArgumentCaptor<SimpleMailMessage> messages = ArgumentCaptor.forClass(SimpleMailMessage.class);
    verify(mail, times(2)).send(messages.capture());
    String first = messages.getAllValues().getFirst().getText().split("/stock-alerts/")[1].strip();
    String second = messages.getAllValues().getLast().getText().split("/stock-alerts/")[1].strip();
    assertThat(first).isNotEqualTo(second);
    assertThat(alerts.view(first).canConfirm()).isFalse();
    assertThatThrownBy(() -> alerts.confirm(first)).isInstanceOf(ResponseStatusException.class);
    String address =
        db.queryForObject(
            "SELECT email FROM stock_alert_subscription WHERE id=?", String.class, subscription());
    db.update("UPDATE product SET stock_quantity=0 WHERE id=?", product.getId());
    db.update(
        "UPDATE stock_alert_confirmation_request SET requested_at=now()-interval '16 minutes' WHERE email_hash=?",
        StockAlertService.hash(address));
    String renewed = request(address);
    alerts.confirm(renewed);
    assertThat(alerts.unsubscribe(first).status()).isEqualTo("CANCELLED");
    assertThat(alerts.unsubscribe(second).status()).isEqualTo("CANCELLED");
    assertThat(
            db.queryForObject(
                "SELECT token_hash FROM stock_alert_unsubscribe_token WHERE token_hash=?",
                String.class,
                StockAlertService.hash(first)))
        .isEqualTo(StockAlertService.hash(first));
  }

  @Test
  void unavailableArchivedModeratedAndOtherShopProductsCannotBeSubscribed() throws Exception {
    assertThatThrownBy(() -> alerts.product("different-shop", product.getId()))
        .isInstanceOf(ResponseStatusException.class);
    restock();
    assertThatThrownBy(() -> request(email())).isInstanceOf(ResponseStatusException.class);
    db.update("UPDATE product SET stock_quantity=0,moderated=true WHERE id=?", product.getId());
    assertThatThrownBy(() -> alerts.product(shop.slug(), product.getId()))
        .isInstanceOf(ResponseStatusException.class);
    db.update("UPDATE product SET moderated=false,archived=true WHERE id=?", product.getId());
    http.perform(get("/api/v1/public/stores/" + shop.slug() + "/products/" + product.getId()))
        .andExpect(status().isNotFound());
  }

  @Test
  void hiddenProductsAndSuspendedOwnersDoNotTriggerDelivery() {
    String token = request(email());
    alerts.confirm(token);
    restock();
    db.update("UPDATE product SET moderated=true WHERE id=?", product.getId());
    worker.deliverNext();
    db.update("UPDATE product SET moderated=false,archived=true WHERE id=?", product.getId());
    worker.deliverNext();
    db.update("UPDATE product SET archived=false WHERE id=?", product.getId());
    db.update(
        "UPDATE user_account SET status='SUSPENDED' WHERE id IN (SELECT user_id FROM business_membership WHERE business_id=?)",
        shop.id());
    worker.deliverNext();
    verifyNoInteractions(mail);
  }

  @Test
  void retriesAreBoundedAndCleanupRemovesExpiredPersonalData() {
    String token = request(email());
    alerts.confirm(token);
    restock();
    doThrow(new MailSendException("synthetic")).when(mail).send(any(SimpleMailMessage.class));
    for (int i = 0; i < 10; i++) {
      db.update(
          "UPDATE stock_alert_subscription SET next_attempt=now() WHERE id=?", subscription());
      worker.deliverNext();
    }
    verify(mail, times(8)).send(any(SimpleMailMessage.class));
    db.update(
        "UPDATE stock_alert_subscription SET expires_at=now()-interval '1 second' WHERE id=?",
        subscription());
    UUID removed = subscription();
    alerts.cleanup();
    assertThat(
            db.queryForObject(
                "SELECT count(*) FROM stock_alert_subscription WHERE product_id=?",
                Integer.class,
                product.getId()))
        .isZero();
    assertThat(
            db.queryForObject(
                "SELECT count(*) FROM stock_alert_unsubscribe_token WHERE subscription_id=?",
                Integer.class,
                removed))
        .isZero();
  }

  @Test
  @Transactional(propagation = Propagation.NOT_SUPPORTED)
  void confirmationEmailIsSentAfterCommitAndConcurrentWorkersSendOnce() throws Exception {
    String address = email();
    try {
      alerts.subscribe(
          shop.slug(), product.getId(), new StockAlertService.Subscribe(address, "fr", true));
      ArgumentCaptor<SimpleMailMessage> confirmation =
          ArgumentCaptor.forClass(SimpleMailMessage.class);
      verify(mail).send(confirmation.capture());
      assertThat(confirmation.getValue().getSubject()).contains("Confirmez");
      String token =
          events.stream(StockAlertService.Confirmation.class)
              .reduce((a, b) -> b)
              .orElseThrow()
              .token();
      alerts.confirm(token);
      restock();
      clearInvocations(mail);
      try (var pool = Executors.newFixedThreadPool(2)) {
        var results =
            pool.invokeAll(
                List.of(
                    Executors.callable(worker::deliverNext),
                    Executors.callable(worker::deliverNext)));
        for (var result : results) result.get(10, TimeUnit.SECONDS);
      }
      verify(mail, times(1)).send(any(SimpleMailMessage.class));
    } finally {
      db.update("DELETE FROM stock_alert_subscription WHERE product_id=?", product.getId());
      db.update(
          "DELETE FROM stock_alert_confirmation_request WHERE email_hash=?",
          StockAlertService.hash(address));
      db.update("UPDATE product SET archived=true WHERE id=?", product.getId());
    }
  }
}
