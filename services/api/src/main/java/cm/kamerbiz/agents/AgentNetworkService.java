package cm.kamerbiz.agents;

import cm.kamerbiz.business.BusinessMembershipAuthorizationService;
import cm.kamerbiz.business.BusinessRole;
import cm.kamerbiz.identity.IdentityService;
import jakarta.persistence.EntityManager;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class AgentNetworkService {
  static final int ATTRIBUTION_DAYS = 30;
  static final Set<BusinessRole> COMMISSION_OWNERS = Set.of(BusinessRole.OWNER);
  private static final SecureRandom RANDOM = new SecureRandom();
  private final cm.kamerbiz.verification.VerificationService verification;

  String eligible() {
    return ELIGIBLE
        + (verification.promotionRequired()
            ? " AND " + cm.kamerbiz.verification.VerificationService.VERIFIED_SQL
            : "");
  }

  private static final String ELIGIBLE =
      """
      pr.enabled AND NOT p.archived AND NOT p.moderated AND p.stock_quantity > 0
      AND (pr.kind <> 'FIXED' OR pr.value <= p.price)
      AND NOT EXISTS (SELECT 1 FROM business_membership m
                      WHERE m.business_id=p.business_id AND m.user_id=:agent)
      AND EXISTS (SELECT 1 FROM business_membership m JOIN user_account owner ON owner.id=m.user_id
                  WHERE m.business_id=p.business_id AND m.role='OWNER' AND owner.status='ACTIVE')
      AND NOT EXISTS (SELECT 1 FROM business_membership m JOIN user_account owner ON owner.id=m.user_id
                  WHERE m.business_id=p.business_id AND m.role='OWNER' AND owner.status<>'ACTIVE')
      """;
  private final JdbcClient db;
  private final IdentityService identities;
  private final EntityManager entities;
  private final BusinessMembershipAuthorizationService memberships;

  public AgentNetworkService(
      JdbcClient db,
      IdentityService identities,
      EntityManager entities,
      BusinessMembershipAuthorizationService memberships,
      cm.kamerbiz.verification.VerificationService verification) {
    this.verification = verification;
    this.db = db;
    this.identities = identities;
    this.entities = entities;
    this.memberships = memberships;
  }

  public record Profile(
      boolean enrolled,
      String payoutPhone,
      String payoutName,
      boolean canEnroll,
      String salesCode) {}

  public record ProfileUpdate(
      @NotBlank @Pattern(regexp = "(?:\\+237)?6[0-9]{8}") String payoutPhone,
      @NotBlank @Size(max = 120) String payoutName) {}

  public record Terms(
      @NotNull Boolean enabled,
      @NotNull @Pattern(regexp = "FIXED|PERCENT") String kind,
      @NotNull @DecimalMin("0") @Digits(integer = 12, fraction = 2) BigDecimal value,
      @Size(max = 500) String conditions) {}

  public record Offer(
      UUID productId,
      String name,
      String description,
      String category,
      BigDecimal price,
      String imageUrl,
      String businessName,
      String storeSlug,
      String kind,
      BigDecimal value,
      String conditions,
      int attributionDays) {}

  public record Link(String url) {}

  record Visit(String storeSlug, UUID productId, String browserToken, String agentStoreSlug) {}

  private record Referral(
      UUID agentId,
      UUID productId,
      String storeSlug,
      String kind,
      BigDecimal value,
      String conditions) {}

  UUID userId(Jwt jwt) {
    UUID id = identities.synchronize(jwt).getId();
    entities.flush();
    return id;
  }

  UUID agentId(Jwt jwt) {
    UUID id = userId(jwt);
    return db.sql("SELECT user_id FROM agent_profile WHERE user_id=?")
        .param(id)
        .query(UUID.class)
        .optional()
        .orElseThrow(() -> new AccessDeniedException("Agent profile required."));
  }

  public Profile profile(Jwt jwt) {
    UUID id = userId(jwt);
    return db.sql(
            "SELECT true AS enrolled, payout_phone, payout_name, true AS can_enroll, sales_code FROM agent_profile WHERE user_id=?")
        .param(id)
        .query(Profile.class)
        .optional()
        .orElseGet(() -> new Profile(false, null, null, !hasBusinessMembership(id), null));
  }

  private boolean hasBusinessMembership(UUID id) {
    return db.sql("SELECT EXISTS (SELECT 1 FROM business_membership WHERE user_id=?)")
        .param(id)
        .query(Boolean.class)
        .single();
  }

  public Profile enroll(Jwt jwt, ProfileUpdate request) {
    UUID id = userId(jwt);
    identities.lockWorkspace(id);
    if (hasBusinessMembership(id)
        && !db.sql("SELECT EXISTS (SELECT 1 FROM agent_profile WHERE user_id=?)")
            .param(id)
            .query(Boolean.class)
            .single()) {
      throw new AccessDeniedException("Use a separate account to register as an agent.");
    }
    String payoutName = request.payoutName().strip();
    String phone =
        request.payoutPhone().length() == 9
            ? "+237" + request.payoutPhone()
            : request.payoutPhone();
    int changed =
        db.sql("UPDATE agent_profile SET payout_phone=?,payout_name=? WHERE user_id=?")
            .params(phone, payoutName, id)
            .update();
    if (changed == 0) {
      String name =
          java.text.Normalizer.normalize(
                  java.util.Objects.toString(jwt.getClaimAsString("given_name"), payoutName)
                      .strip()
                      .split("\\s+")[0],
                  java.text.Normalizer.Form.NFD)
              .replaceAll("[^a-zA-Z]", "")
              .toUpperCase(java.util.Locale.ROOT);
      if (name.isEmpty()) name = "AGENT";
      name = name.substring(0, Math.min(8, name.length()));
      boolean inserted = false;
      for (int attempt = 0; attempt < 20 && !inserted; attempt++) {
        String code = name + "-" + (100000 + new java.security.SecureRandom().nextInt(900000));
        inserted =
            db.sql(
                        "INSERT INTO agent_profile(user_id,payout_phone,payout_name,sales_code) VALUES(?,?,?,?) ON CONFLICT DO NOTHING")
                    .params(id, phone, payoutName, code)
                    .update()
                == 1;
      }
      if (!inserted)
        throw new ResponseStatusException(HttpStatus.CONFLICT, "Please retry agent enrollment.");
    }
    db.sql(
            """
            INSERT INTO user_platform_role(id,user_id,role) VALUES(gen_random_uuid(),?,'AGENT')
            ON CONFLICT (user_id,role) DO NOTHING
            """)
        .param(id)
        .update();
    return profile(jwt);
  }

  public Terms promotion(Jwt jwt, UUID business, UUID product) {
    memberships.requireMembership(jwt, business, COMMISSION_OWNERS);
    return db.sql(
            """
            SELECT coalesce(pr.enabled,false) AS enabled,coalesce(pr.kind,'FIXED') AS kind,
              coalesce(pr.value,0) AS value,coalesce(pr.conditions,'') AS conditions
            FROM product p LEFT JOIN product_promotion pr ON pr.product_id=p.id
            WHERE p.id=? AND p.business_id=?
            """)
        .params(product, business)
        .query(Terms.class)
        .optional()
        .orElseThrow(AgentNetworkService::missing);
  }

  public Terms configure(Jwt jwt, UUID business, UUID product, Terms terms) {
    UUID actor = memberships.requireMembership(jwt, business, COMMISSION_OWNERS).getUser().getId();
    BigDecimal price =
        db.sql("SELECT price FROM product WHERE id=? AND business_id=? FOR UPDATE")
            .params(product, business)
            .query(BigDecimal.class)
            .optional()
            .orElseThrow(AgentNetworkService::missing);
    if (!terms.enabled()) {
      db.sql(
              "UPDATE product_promotion SET enabled=false,updated_by=?,updated_at=now() WHERE product_id=?")
          .params(actor, product)
          .update();
      return promotion(jwt, business, product);
    }
    boolean fixed = "FIXED".equals(terms.kind());
    if (terms.value().signum() <= 0
        || (fixed
            && (terms.value().stripTrailingZeros().scale() > 0
                || terms.value().compareTo(price) > 0))
        || (!fixed && terms.value().compareTo(BigDecimal.valueOf(100)) > 0)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid commission terms.");
    }
    String conditions = terms.conditions() == null ? "" : terms.conditions().strip();
    db.sql(
            """
            INSERT INTO product_promotion(product_id,enabled,kind,value,conditions,updated_by)
            VALUES(?,true,?,?,?,?)
            ON CONFLICT(product_id) DO UPDATE SET enabled=true,kind=excluded.kind,value=excluded.value,
              conditions=excluded.conditions,updated_by=excluded.updated_by,updated_at=now()
            """)
        .params(product, terms.kind(), terms.value(), conditions, actor)
        .update();
    return new Terms(true, terms.kind(), terms.value(), conditions);
  }

  static int offset(int page) {
    if (page < 0 || page > 1_000_000)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid page.");
    return Math.multiplyExact(page, 50);
  }

  public List<Offer> offers(Jwt jwt, String q, String category, int page) {
    return db.sql(
            """
            SELECT p.id AS product_id,p.name,p.description,p.category,p.price,p.image_url,
              b.name AS business_name,b.slug AS store_slug,pr.kind,pr.value,pr.conditions,30 AS attribution_days
            FROM product p JOIN product_promotion pr ON pr.product_id=p.id
            JOIN business_account b ON b.id=p.business_id WHERE
            """
                + eligible()
                + """
                 AND strpos(lower(p.name || ' ' || b.name),lower(:q))>0
                 AND (:cat='' OR lower(btrim(p.category))=lower(:cat))
                 ORDER BY p.name,p.id LIMIT 50 OFFSET :offset
                """)
        .param("agent", agentId(jwt))
        .param("q", q.strip())
        .param("cat", category.strip())
        .param("offset", offset(page))
        .query(Offer.class)
        .list();
  }

  public List<String> categories(Jwt jwt) {
    return db.sql(
            "SELECT min(btrim(p.category)) FROM product p "
                + "JOIN product_promotion pr ON pr.product_id=p.id JOIN business_account b ON b.id=p.business_id WHERE "
                + eligible()
                + " AND nullif(btrim(p.category),'') IS NOT NULL GROUP BY lower(btrim(p.category)) ORDER BY lower(btrim(p.category))")
        .param("agent", agentId(jwt))
        .query(String.class)
        .list();
  }

  public Link link(Jwt jwt, UUID product) {
    UUID agent = agentId(jwt);
    String token =
        db.sql(
                """
                INSERT INTO referral_link(agent_id,product_id,token)
                SELECT :agent,p.id,:token FROM product p JOIN product_promotion pr ON pr.product_id=p.id
                WHERE p.id=:id AND
                """
                    + eligible()
                    + """
                    ON CONFLICT (agent_id,product_id) DO UPDATE SET product_id=excluded.product_id
                    RETURNING token
                    """)
            .param("agent", agent)
            .param("token", token())
            .param("id", product)
            .query(String.class)
            .optional()
            .orElseThrow(AgentNetworkService::missing);
    return new Link("/api/v1/public/referrals/" + token);
  }

  public Visit visit(String referral, String browser) {
    if (!validToken(referral)) throw missing();
    Referral r =
        db.sql(
                """
                SELECT l.agent_id,p.id AS product_id,b.slug AS store_slug,pr.kind,pr.value,pr.conditions
                FROM referral_link l JOIN product p ON p.id=l.product_id
                JOIN business_account b ON b.id=p.business_id
                JOIN product_promotion pr ON pr.product_id=p.id
                JOIN user_account u ON u.id=l.agent_id AND u.status='ACTIVE'
                WHERE l.token=:token AND
                """
                    + eligible().replace(":agent", "l.agent_id")
                    + " FOR SHARE OF p,pr,u")
            .param("token", referral)
            .query(Referral.class)
            .optional()
            .orElseThrow(AgentNetworkService::missing);
    // Accept an existing bearer only if this server previously issued it for a live attribution.
    boolean known =
        validToken(browser)
            && db.sql(
                    """
                    SELECT EXISTS(SELECT 1 FROM referral_attribution WHERE browser_hash=? AND expires_at>now())
                    """)
                .param(hash(browser))
                .query(Boolean.class)
                .single();
    String bearer = known ? browser : token();
    db.sql(
            """
            INSERT INTO referral_attribution(browser_hash,product_id,agent_id,token,clicked_at,expires_at,
              kind,value,conditions,click_id) VALUES(?,?,?,?,statement_timestamp(),statement_timestamp()+interval '30 days',?,?,?,gen_random_uuid())
            ON CONFLICT(browser_hash,product_id) DO UPDATE SET agent_id=excluded.agent_id,
              token=excluded.token,click_id=excluded.click_id,clicked_at=excluded.clicked_at,expires_at=excluded.expires_at,
              kind=excluded.kind,value=excluded.value,conditions=excluded.conditions
            WHERE referral_attribution.clicked_at<=excluded.clicked_at
            """)
        .params(
            hash(bearer), r.productId(), r.agentId(), referral, r.kind(), r.value(), r.conditions())
        .update();
    db.sql(
            "UPDATE referral_link SET clicks=clicks+1,measured_clicks=measured_clicks+1 WHERE token=?")
        .param(referral)
        .update();
    db.sql(
            """
            INSERT INTO referral_daily_traffic(token,day,clicks)
            VALUES (?,(statement_timestamp() AT TIME ZONE 'Africa/Douala')::date,1)
            ON CONFLICT(token,day) DO UPDATE SET clicks=referral_daily_traffic.clicks+1
            """)
        .param(referral)
        .update();
    String agentStoreSlug =
        db.sql("SELECT slug FROM agent_storefront WHERE agent_id=? AND published")
            .param(r.agentId())
            .query(String.class)
            .optional()
            .orElse(null);
    return new Visit(r.storeSlug(), r.productId(), bearer, agentStoreSlug);
  }

  @Transactional(propagation = Propagation.MANDATORY)
  public void attribute(UUID orderId, String browserToken) {
    if (!validToken(browserToken)) return;
    var auth = SecurityContextHolder.getContext().getAuthentication();
    Jwt shopper = auth != null && auth.getPrincipal() instanceof Jwt jwt ? jwt : null;
    db.sql(
            """
            WITH eligible AS (
              SELECT i.id AS item_id,i.order_id,i.product_id,o.business_id,i.line_total,i.quantity,
                a.agent_id,a.token,a.kind,a.value,a.conditions,a.clicked_at,a.click_id,
                least(trunc(i.line_total),round(CASE WHEN a.kind='FIXED' THEN a.value*i.quantity
                    ELSE i.line_total*a.value/100 END)) AS earnings
              FROM customer_order_item i JOIN customer_order o ON o.id=i.order_id
              JOIN referral_attribution a ON a.product_id=i.product_id
              JOIN agent_profile ag ON ag.user_id=a.agent_id
              JOIN user_account u ON u.id=ag.user_id AND u.status='ACTIVE'
              WHERE o.id=:order AND a.browser_hash=:browser AND a.expires_at>statement_timestamp()
               AND NOT (u.identity_issuer=:issuer AND u.identity_subject=:subject)
               AND regexp_replace(o.phone,'[^0-9]','','g') NOT IN
                 (right(ag.payout_phone,9),substring(ag.payout_phone,2),'00'||substring(ag.payout_phone,2))
               AND NOT EXISTS(SELECT 1 FROM business_membership m WHERE m.business_id=o.business_id AND m.user_id=a.agent_id)
            ), created AS (
              INSERT INTO agent_commission(order_id,order_item_id,product_id,business_id,agent_id,token,
                kind,value,conditions,clicked_at,click_id,quantity,basis,original_amount,amount,status)
              SELECT order_id,item_id,product_id,business_id,agent_id,token,kind,value,conditions,clicked_at,click_id,
                 quantity,line_total,earnings,earnings,'PENDING' FROM eligible
              ON CONFLICT(order_item_id) DO NOTHING RETURNING id,status,amount
            )
            INSERT INTO commission_event(commission_id,status,amount,reason)
            SELECT id,status,amount,'CHECKOUT' FROM created
            """)
        .param("order", orderId)
        .param("browser", hash(browserToken))
        .param("issuer", shopper == null ? "" : shopper.getIssuer().toString())
        .param("subject", shopper == null ? "" : shopper.getSubject())
        .update();
  }

  @Scheduled(fixedDelayString = "${app.agents.expiry-sweep-ms:3600000}")
  public void purgeExpiredAttributions() {
    db.sql("DELETE FROM referral_attribution WHERE expires_at<=now()").update();
  }

  static ResponseStatusException missing() {
    return new ResponseStatusException(HttpStatus.NOT_FOUND);
  }

  private boolean validToken(String token) {
    return token != null && token.matches("[a-zA-Z0-9_-]{43}");
  }

  private String token() {
    byte[] bytes = new byte[32];
    RANDOM.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }

  private String hash(String token) {
    try {
      return HexFormat.of()
          .formatHex(
              MessageDigest.getInstance("SHA-256")
                  .digest(token.getBytes(StandardCharsets.US_ASCII)));
    } catch (NoSuchAlgorithmException ex) {
      throw new IllegalStateException(ex);
    }
  }
}
