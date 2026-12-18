package cm.kamerbiz.agents;

import cm.kamerbiz.catalog.ProductImageValidator;
import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.*;
import java.math.BigDecimal;
import java.util.*;
import java.util.List;
import javax.imageio.ImageIO;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Validated
@RequestMapping("/api/v1")
@Transactional
public class AgentStorefrontController {
  private final JdbcTemplate db;
  private final AgentNetworkService agents;
  private final cm.kamerbiz.verification.VerificationService verification;

  private String eligible() {
    return ELIGIBLE
        + (verification.promotionRequired()
            ? " AND " + cm.kamerbiz.verification.VerificationService.VERIFIED_SQL
            : "");
  }

  private static final String ELIGIBLE =
      """
      not p.archived and not p.moderated and p.stock_quantity>0 and coalesce(pr.enabled,false)
      and (pr.kind<>'FIXED' or pr.value<=p.price)
      and not exists(select 1 from business_membership m where m.business_id=p.business_id and m.user_id=s.agent_id)
      and exists(select 1 from business_membership m join user_account owner on owner.id=m.user_id
        where m.business_id=p.business_id and m.role='OWNER' and owner.status='ACTIVE')
      and not exists(select 1 from business_membership m join user_account owner on owner.id=m.user_id
        where m.business_id=p.business_id and m.role='OWNER' and owner.status<>'ACTIVE')
      """;

  public AgentStorefrontController(
      JdbcTemplate db,
      AgentNetworkService agents,
      cm.kamerbiz.verification.VerificationService verification) {
    this.verification = verification;
    this.db = db;
    this.agents = agents;
  }

  public record ProfileRequest(
      @NotBlank @Size(max = 120) String name,
      @NotBlank @Size(min = 3, max = 60) @Pattern(regexp = "[a-z0-9]+(?:-[a-z0-9]+)*") String slug,
      @Size(max = 500) String introduction,
      @Min(0) int expectedRevision) {}

  public record Selection(
      @NotNull @Size(max = 100) List<@NotNull UUID> productIds, @Min(0) int expectedRevision) {}

  public record Visibility(@NotNull Boolean published, @Min(0) int expectedRevision) {}

  public record SavedProduct(
      UUID productId,
      String name,
      String businessName,
      @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal price,
      String imageUrl,
      boolean eligible) {}

  public record OwnerProfile(
      boolean exists,
      String name,
      String slug,
      String introduction,
      boolean published,
      int revision,
      boolean hasPhoto,
      int photoRevision,
      List<SavedProduct> products) {}

  public record PublicProduct(
      UUID productId,
      String name,
      String businessName,
      String city,
      String category,
      @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal price,
      String imageUrl,
      String referralUrl) {}

  public record PublicProfile(
      String name,
      String introduction,
      String photoUrl,
      List<PublicProduct> products,
      boolean hasNext) {}

  private UUID lock(Jwt jwt, int expected) {
    UUID agent = agents.agentId(jwt);
    db.queryForObject(
        "select 1 from pg_advisory_xact_lock(hashtextextended(?,0))",
        Integer.class,
        "agent-storefront:" + agent);
    Integer actual =
        db
            .queryForList(
                "select revision from agent_storefront where agent_id=?", Integer.class, agent)
            .stream()
            .findFirst()
            .orElse(0);
    if (actual != expected) throw conflict("Storefront changed. Refresh before saving.");
    return agent;
  }

  @GetMapping("/agent/storefront")
  @Transactional(readOnly = true)
  public OwnerProfile own(@AuthenticationPrincipal Jwt jwt) {
    return owner(agents.agentId(jwt));
  }

  private OwnerProfile owner(UUID agent) {
    var rows =
        db.queryForList(
            "select name,slug,introduction,published,revision,photo is not null as has_photo,photo_revision from agent_storefront where agent_id=?",
            agent);
    if (rows.isEmpty()) {
      String code =
          db.queryForObject(
              "select sales_code from agent_profile where user_id=?", String.class, agent);
      return new OwnerProfile(
          false,
          "",
          "agent-" + code.substring(3).toLowerCase(Locale.ROOT),
          "",
          false,
          0,
          false,
          0,
          List.of());
    }
    var profile = rows.getFirst();
    var products =
        db.query(
            """
            select p.id,p.name,b.name,p.price,p.image_url,(
            """
                + eligible()
                + """
                ) as eligible from agent_storefront_product s join product p on p.id=s.product_id
                join business_account b on b.id=p.business_id left join product_promotion pr on pr.product_id=p.id
                where s.agent_id=? order by s.position
                """,
            (rs, n) ->
                new SavedProduct(
                    rs.getObject(1, UUID.class),
                    rs.getString(2),
                    rs.getString(3),
                    rs.getBigDecimal(4),
                    rs.getString(5),
                    rs.getBoolean(6)),
            agent);
    return new OwnerProfile(
        true,
        (String) profile.get("name"),
        (String) profile.get("slug"),
        (String) profile.get("introduction"),
        (Boolean) profile.get("published"),
        (Integer) profile.get("revision"),
        (Boolean) profile.get("has_photo"),
        (Integer) profile.get("photo_revision"),
        products);
  }

  @PutMapping("/agent/storefront")
  public OwnerProfile save(
      @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody ProfileRequest request) {
    UUID agent = lock(jwt, request.expectedRevision());
    OwnerProfile prior = owner(agent);
    if (prior.exists() && !prior.slug().equals(request.slug()))
      throw conflict("The shared storefront address cannot be renamed.");
    String intro = request.introduction() == null ? "" : request.introduction().strip();
    try {
      if (!prior.exists())
        db.update(
            "insert into agent_storefront(agent_id,slug,name,introduction) values(?,?,?,?)",
            agent,
            request.slug(),
            request.name().strip(),
            intro);
      else
        db.update(
            "update agent_storefront set name=?,introduction=?,revision=revision+1,updated_at=now() where agent_id=?",
            request.name().strip(),
            intro,
            agent);
    } catch (DuplicateKeyException exception) {
      throw conflict("This storefront address is already in use.");
    }
    return owner(agent);
  }

  @PutMapping("/agent/storefront/products")
  public OwnerProfile select(
      @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Selection request) {
    UUID agent = lock(jwt, request.expectedRevision());
    OwnerProfile prior = owner(agent);
    if (!prior.exists()) throw missing();
    if (new HashSet<>(request.productIds()).size() != request.productIds().size())
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose each product once.");
    Set<UUID> existing =
        new HashSet<>(prior.products().stream().map(SavedProduct::productId).toList());
    for (UUID product : request.productIds().stream().sorted().toList())
      if (!existing.contains(product)) {
        // Existing saved products may become unavailable; new additions must be eligible now.
        agents.link(jwt, product);
      }
    db.update("delete from agent_storefront_product where agent_id=?", agent);
    for (int i = 0; i < request.productIds().size(); i++)
      db.update(
          "insert into agent_storefront_product(agent_id,product_id,position) values(?,?,?)",
          agent,
          request.productIds().get(i),
          i);
    bump(agent);
    return owner(agent);
  }

  @PatchMapping("/agent/storefront/visibility")
  public OwnerProfile visibility(
      @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Visibility request) {
    UUID agent = lock(jwt, request.expectedRevision());
    OwnerProfile prior = owner(agent);
    if (!prior.exists()) throw missing();
    if (request.published()
        && !prior.published()
        && prior.products().stream().noneMatch(SavedProduct::eligible))
      throw new ResponseStatusException(
          HttpStatus.UNPROCESSABLE_ENTITY, "Add an available product before publishing.");
    db.update(
        "update agent_storefront set published=?,revision=revision+1,updated_at=now() where agent_id=?",
        request.published(),
        agent);
    return owner(agent);
  }

  private void bump(UUID agent) {
    db.update(
        "update agent_storefront set revision=revision+1,updated_at=now() where agent_id=?", agent);
  }

  @PutMapping(value = "/agent/storefront/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public OwnerProfile upload(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam @Min(0) int expectedRevision,
      @RequestPart("file") MultipartFile file) {
    UUID agent = lock(jwt, expectedRevision);
    if (!owner(agent).exists()) throw missing();
    byte[] photo = photo(file);
    db.update(
        "update agent_storefront set photo=?,photo_revision=photo_revision+1,revision=revision+1,updated_at=now() where agent_id=?",
        photo,
        agent);
    return owner(agent);
  }

  @DeleteMapping("/agent/storefront/photo")
  public OwnerProfile deletePhoto(
      @AuthenticationPrincipal Jwt jwt, @RequestParam @Min(0) int expectedRevision) {
    UUID agent = lock(jwt, expectedRevision);
    if (!owner(agent).exists()) throw missing();
    db.update(
        "update agent_storefront set photo=null,photo_revision=photo_revision+1,revision=revision+1,updated_at=now() where agent_id=?",
        agent);
    return owner(agent);
  }

  @GetMapping("/agent/storefront/photo")
  @Transactional(readOnly = true)
  public ResponseEntity<byte[]> privatePhoto(@AuthenticationPrincipal Jwt jwt) {
    return image(agents.agentId(jwt));
  }

  private byte[] photo(MultipartFile file) {
    if (file == null || file.isEmpty() || file.getSize() > 5 * 1024 * 1024)
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Use a JPEG, PNG or WebP under 5 MB.");
    try {
      byte[] bytes = file.getBytes();
      new ProductImageValidator().validate(bytes, file.getContentType());
      BufferedImage input = ImageIO.read(new ByteArrayInputStream(bytes));
      if (input == null) throw new IllegalArgumentException();
      double scale = Math.min(1, 512.0 / Math.max(input.getWidth(), input.getHeight()));
      BufferedImage output =
          new BufferedImage(
              Math.max(1, (int) Math.round(input.getWidth() * scale)),
              Math.max(1, (int) Math.round(input.getHeight() * scale)),
              BufferedImage.TYPE_INT_ARGB);
      Graphics2D graphics = output.createGraphics();
      try {
        graphics.setRenderingHint(
            RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        graphics.drawImage(input, 0, 0, output.getWidth(), output.getHeight(), null);
      } finally {
        graphics.dispose();
      }
      var buffer = new ByteArrayOutputStream();
      ImageIO.write(output, "png", buffer);
      if (buffer.size() > 2 * 1024 * 1024) throw new IllegalArgumentException();
      return buffer.toByteArray();
    } catch (IOException | IllegalArgumentException exception) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The photo could not be read.");
    }
  }

  private ResponseEntity<byte[]> image(UUID agent) {
    byte[] bytes =
        db
            .query(
                "select photo from agent_storefront where agent_id=? and photo is not null",
                (rs, n) -> rs.getBytes(1),
                agent)
            .stream()
            .findFirst()
            .orElseThrow(AgentStorefrontController::missing);
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .contentType(MediaType.IMAGE_PNG)
        .body(bytes);
  }

  private Map<String, Object> published(String slug) {
    if (slug.length() > 60 || !slug.matches("[a-z0-9]+(?:-[a-z0-9]+)*")) throw missing();
    return db
        .queryForList(
            "select s.agent_id,s.name,s.introduction,s.photo is not null as has_photo,s.photo_revision from agent_storefront s join user_account u on u.id=s.agent_id where s.slug=? and s.published and u.status='ACTIVE'",
            slug)
        .stream()
        .findFirst()
        .orElseThrow(AgentStorefrontController::missing);
  }

  @GetMapping("/public/agents/{slug}")
  @Transactional(
      readOnly = true,
      isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
  public ResponseEntity<PublicProfile> publicStore(
      @PathVariable String slug,
      @RequestParam(defaultValue = "") String q,
      @RequestParam(defaultValue = "0") int page) {
    if (q.length() > 160 || page < 0 || page > 1_000_000)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    var profile = published(slug);
    var rows =
        db.query(
            """
            select p.id,p.name,b.name,b.city,p.category,p.price,p.image_url,l.token
            from agent_storefront_product s join product p on p.id=s.product_id
            join business_account b on b.id=p.business_id join product_promotion pr on pr.product_id=p.id
            join referral_link l on l.agent_id=s.agent_id and l.product_id=s.product_id
            where s.agent_id=? and (
            """
                + eligible()
                + """
                ) and strpos(lower(p.name||' '||b.name||' '||coalesce(p.category,'')||' '||coalesce(b.city,'')),lower(?))>0
                order by s.position limit 25 offset ?
                """,
            (rs, n) ->
                new PublicProduct(
                    rs.getObject(1, UUID.class),
                    rs.getString(2),
                    rs.getString(3),
                    rs.getString(4),
                    rs.getString(5),
                    rs.getBigDecimal(6),
                    rs.getString(7),
                    "/api/v1/public/referrals/" + rs.getString(8)),
            profile.get("agent_id"),
            q.strip(),
            (long) page * 24);
    String photo =
        (Boolean) profile.get("has_photo")
            ? "/api/v1/public/agents/" + slug + "/photo?v=" + profile.get("photo_revision")
            : null;
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(
            new PublicProfile(
                (String) profile.get("name"),
                (String) profile.get("introduction"),
                photo,
                rows.subList(0, Math.min(24, rows.size())),
                rows.size() > 24));
  }

  @GetMapping("/public/agents/{slug}/photo")
  @Transactional(readOnly = true)
  public ResponseEntity<byte[]> publicPhoto(@PathVariable String slug) {
    return image((UUID) published(slug).get("agent_id"));
  }

  private static ResponseStatusException conflict(String reason) {
    return new ResponseStatusException(HttpStatus.CONFLICT, reason);
  }

  private static ResponseStatusException missing() {
    return new ResponseStatusException(HttpStatus.NOT_FOUND);
  }
}
