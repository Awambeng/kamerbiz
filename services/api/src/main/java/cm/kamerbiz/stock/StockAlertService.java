package cm.kamerbiz.stock;

import cm.kamerbiz.catalog.ProductRepository;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class StockAlertService {
  static final String VISIBLE =
      """
      NOT p.archived AND NOT p.moderated
      AND EXISTS (SELECT 1 FROM business_membership m JOIN user_account u ON u.id=m.user_id
        WHERE m.business_id=p.business_id AND m.role='OWNER' AND u.status='ACTIVE')
      AND NOT EXISTS (SELECT 1 FROM business_membership m JOIN user_account u ON u.id=m.user_id
        WHERE m.business_id=p.business_id AND m.role='OWNER' AND u.status<>'ACTIVE')
      """;
  private static final SecureRandom RANDOM = new SecureRandom();
  private final JdbcClient db;
  private final ProductRepository products;
  private final ApplicationEventPublisher events;
  private final boolean emailEnabled;

  public StockAlertService(
      JdbcClient db,
      ProductRepository products,
      ApplicationEventPublisher events,
      @Value("${app.notifications.email-enabled:false}") boolean emailEnabled) {
    this.db = db;
    this.products = products;
    this.events = events;
    this.emailEnabled = emailEnabled;
  }

  public record Subscribe(
      @NotBlank @Email @Size(max = 254) String email,
      @NotNull @Pattern(regexp = "en|fr") String language,
      @NotNull @AssertTrue Boolean consent) {}

  public record ProductInfo(
      UUID id,
      String name,
      String description,
      String category,
      BigDecimal price,
      int stockQuantity,
      String imageUrl,
      List<String> imageUrls,
      boolean stockAlertsAvailable) {}

  public record AlertView(
      String status, String productName, String storeName, String productUrl, boolean canConfirm) {}

  public record Confirmation(UUID id, String token) {}

  record Subscription(
      UUID id,
      UUID productId,
      String email,
      String language,
      String state,
      String confirmationHash,
      Instant confirmationExpiresAt,
      Instant expiresAt) {}

  private record Available(UUID id, int stockQuantity) {}

  public ProductInfo product(String slug, UUID product) {
    Available visible =
        db.sql(
                "SELECT p.id,p.stock_quantity FROM product p JOIN business_account b ON b.id=p.business_id WHERE b.slug=? AND p.id=? AND "
                    + VISIBLE)
            .params(slug, product)
            .query(Available.class)
            .optional()
            .orElseThrow(StockAlertService::missing);
    var p = products.findById(visible.id()).orElseThrow(StockAlertService::missing);
    return new ProductInfo(
        p.getId(),
        p.getName(),
        p.getDescription(),
        p.getCategory(),
        p.getPrice(),
        visible.stockQuantity(),
        p.getImageUrl(),
        p.getImageUrls(),
        emailEnabled);
  }

  public void subscribe(String slug, UUID product, Subscribe input) {
    if (!emailEnabled)
      throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Alerts unavailable.");
    if (input.email() == null
        || input.language() == null
        || !Boolean.TRUE.equals(input.consent())
        || !List.of("en", "fr").contains(input.language()))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Confirm consent and language.");
    var info = product(slug, product);
    if (info.stockQuantity() > 0)
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Product is available.");
    String email = input.email().strip().toLowerCase(Locale.ROOT);
    if (email.length() > 254
        || email.indexOf('@') < 1
        || email.chars().anyMatch(Character::isISOControl))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid email.");
    // Serialize anonymous confirmation limits; no SMTP occurs in this transaction.
    db.sql("SELECT pg_advisory_xact_lock(821001)").query((rs, row) -> true).single();
    boolean active =
        db.sql(
                "SELECT EXISTS(SELECT 1 FROM stock_alert_subscription WHERE product_id=? AND email=? AND state='ACTIVE' AND expires_at>now())")
            .params(product, email)
            .query(Boolean.class)
            .single();
    if (active) return;
    String emailHash = hash(email);
    boolean limited =
        db.sql(
                """
                SELECT (SELECT count(*) FROM stock_alert_confirmation_request WHERE email_hash=:email AND requested_at>now()-interval '24 hours')>=3
                  OR EXISTS(SELECT 1 FROM stock_alert_confirmation_request WHERE email_hash=:email AND requested_at>now()-interval '15 minutes')
                  OR (SELECT count(*) FROM stock_alert_confirmation_request WHERE requested_at>now()-interval '1 hour')>=100
                """)
            .param("email", emailHash)
            .query(Boolean.class)
            .single();
    if (limited) return;
    String token = token();
    UUID id =
        db.sql(
                """
                INSERT INTO stock_alert_subscription(product_id,email,language,confirmation_hash,confirmation_expires_at)
                VALUES(?,?,?,?,now()+interval '24 hours')
                ON CONFLICT(product_id,email) DO UPDATE SET language=excluded.language,state='PENDING',
                  confirmation_hash=excluded.confirmation_hash,confirmation_expires_at=excluded.confirmation_expires_at,
                  confirmation_status='PENDING',requested_at=now(),activated_at=null,sent_at=null,cancelled_at=null,
                  expires_at=now()+interval '90 days',attempts=0,next_attempt=now(),failure_kind=null
                RETURNING id
                """)
            .params(product, email, input.language(), hash(token))
            .query(UUID.class)
            .single();
    db.sql("INSERT INTO stock_alert_confirmation_request(email_hash) VALUES(?)")
        .param(emailHash)
        .update();
    events.publishEvent(new Confirmation(id, token));
  }

  Subscription subscription(String token, boolean confirmationOnly) {
    if (token == null || !token.matches("[A-Za-z0-9_-]{43}")) throw missing();
    String condition =
        confirmationOnly
            ? "s.confirmation_hash=:token"
            : "(s.confirmation_hash=:token OR EXISTS(SELECT 1 FROM stock_alert_unsubscribe_token t WHERE t.subscription_id=s.id AND t.token_hash=:token))";
    return db.sql(
            "SELECT s.id,s.product_id,s.email,s.language,s.state,s.confirmation_hash,s.confirmation_expires_at,s.expires_at FROM stock_alert_subscription s WHERE "
                + condition
                + " FOR UPDATE OF s")
        .param("token", hash(token))
        .query(Subscription.class)
        .optional()
        .orElseThrow(StockAlertService::missing);
  }

  public AlertView view(String token) {
    var s = subscription(token, false);
    boolean expired =
        !s.expiresAt().isAfter(Instant.now())
            || (s.state().equals("PENDING") && !s.confirmationExpiresAt().isAfter(Instant.now()));
    return db.sql(
            "SELECT p.name AS product_name,b.name AS store_name,'/store/'||b.slug||'/p/'||p.id AS product_url FROM product p JOIN business_account b ON b.id=p.business_id WHERE p.id=?")
        .param(s.productId())
        .query((rs, row) ->
            new AlertView(
                expired ? "EXPIRED" : s.state(),
                rs.getString("product_name"),
                rs.getString("store_name"),
                rs.getString("product_url"),
                !expired
                    && s.state().equals("PENDING")
                    && hash(token).equals(s.confirmationHash())))
        .single();
  }

  public AlertView confirm(String token) {
    var s = subscription(token, true);
    if (s.state().equals("CANCELLED")
        || s.state().equals("SENT")
        || !s.expiresAt().isAfter(Instant.now())
        || !s.confirmationExpiresAt().isAfter(Instant.now()))
      throw new ResponseStatusException(
          HttpStatus.GONE, "This confirmation has expired or closed.");
    db.sql(
            "UPDATE stock_alert_subscription SET state='ACTIVE',activated_at=coalesce(activated_at,now()) WHERE id=?")
        .param(s.id())
        .update();
    return view(token);
  }

  public AlertView unsubscribe(String token) {
    var s = subscription(token, false);
    db.sql(
            "UPDATE stock_alert_subscription SET state='CANCELLED',cancelled_at=coalesce(cancelled_at,now()) WHERE id=?")
        .param(s.id())
        .update();
    return view(token);
  }

  @Scheduled(
      fixedDelayString = "${app.stock-alerts.cleanup-delay-ms:3600000}",
      initialDelayString = "${app.stock-alerts.cleanup-delay-ms:3600000}")
  public void cleanup() {
    db.sql(
            """
            DELETE FROM stock_alert_subscription WHERE expires_at<now()
              OR (state='PENDING' AND confirmation_expires_at<now())
              OR (state='CANCELLED' AND cancelled_at<now()-interval '30 days')
              OR (state='SENT' AND sent_at<now()-interval '30 days')
            """)
        .update();
    db.sql(
            "DELETE FROM stock_alert_confirmation_request WHERE requested_at<now()-interval '24 hours'")
        .update();
  }

  static String token() {
    byte[] bytes = new byte[32];
    RANDOM.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }

  static String hash(String value) {
    try {
      return HexFormat.of()
          .formatHex(
              MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }

  static ResponseStatusException missing() {
    return new ResponseStatusException(HttpStatus.NOT_FOUND, "Alert not found.");
  }
}
