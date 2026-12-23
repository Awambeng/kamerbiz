package cm.kamerbiz.orders;

import cm.kamerbiz.business.BusinessMembershipAuthorizationService;
import cm.kamerbiz.business.BusinessRole;
import cm.kamerbiz.catalog.Product;
import cm.kamerbiz.catalog.ProductRepository;
import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@RestController
@Validated
@RequestMapping("/api/v1/businesses/{businessId}/shop-sales")
public class ShopSaleController {
  private static final Set<BusinessRole> SELLERS = Set.of(BusinessRole.OWNER, BusinessRole.MANAGER);
  private static final SecureRandom RANDOM = new SecureRandom();
  private final BusinessMembershipAuthorizationService auth;
  private final ProductRepository products;
  private final CustomerOrderRepository orders;
  private final CustomerOrderItemRepository items;
  private final OrderStatusEventRepository events;
  private final JdbcTemplate db;
  private final ObjectMapper mapper = new ObjectMapper();

  public ShopSaleController(
      BusinessMembershipAuthorizationService auth,
      ProductRepository products,
      CustomerOrderRepository orders,
      CustomerOrderItemRepository items,
      OrderStatusEventRepository events,
      JdbcTemplate db) {
    this.auth = auth;
    this.products = products;
    this.orders = orders;
    this.items = items;
    this.events = events;
    this.db = db;
  }

  public record Selection(@NotNull UUID productId, @Min(1) @Max(100) int quantity) {}

  public record Input(
      @NotEmpty @Size(max = 50) List<@NotNull @Valid Selection> items,
      @NotNull @Pattern(regexp = "CASH|MTN_MOMO|ORANGE_MONEY") String paymentMethod,
      @Size(max = 120) String paymentReference,
      @Size(max = 160) String customerName,
      @Size(max = 32) String phone,
      @Size(max = 500) String note,
      @Size(max = 15) String agentCode) {}

  public record RecordRequest(
      @NotNull @Valid Input sale,
      @NotNull UUID requestKey,
      @NotNull @Pattern(regexp = "[a-f0-9]{64}") String quoteKey,
      @AssertTrue boolean paymentReceived) {}

  public record AvailableProduct(
      UUID id,
      String name,
      String code,
      @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal price,
      int stockQuantity) {}

  public record QuoteLine(
      UUID productId,
      String name,
      @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal unitPrice,
      int quantity,
      @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal total,
      @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal commission,
      String kind,
      @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal value,
      String conditions) {}

  public record Quote(
      List<QuoteLine> lines,
      @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal total,
      @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal commission,
      String agentName,
      String agentCode,
      String quoteKey) {}

  public record Receipt(
      UUID orderId,
      String reference,
      String statusUrl,
      @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal total,
      String paymentMethod,
      String paymentReference,
      String agentCode,
      String recordedBy,
      Instant recordedAt,
      @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal commission) {}

  private record Agent(UUID id, String name, String code, String phone) {}

  private record Reviewed(Quote quote, List<Product> products, Agent agent) {}

  @GetMapping("/products")
  @Transactional(readOnly = true)
  public VendorPage<AvailableProduct> products(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID businessId,
      @RequestParam(defaultValue = "") String search,
      @RequestParam(defaultValue = "0") int page) {
    auth.requireMembership(jwt, businessId, SELLERS);
    if (search.length() > 160 || page < 0 || page > 1_000_000) throw bad("INVALID_SEARCH");
    var rows =
        db.query(
            """
            select id,name,product_code,price,stock_quantity from product
            where business_id=? and not archived and not moderated and stock_quantity>0
              and strpos(lower(name||' '||product_code||' '||coalesce(category,'')),lower(?))>0
            order by name,id limit 26 offset ?
            """,
            (rs, n) ->
                new AvailableProduct(
                    rs.getObject(1, UUID.class),
                    rs.getString(2),
                    rs.getString(3),
                    rs.getBigDecimal(4),
                    rs.getInt(5)),
            businessId,
            search.strip(),
            (long) page * 25);
    return new VendorPage<>(rows.subList(0, Math.min(25, rows.size())), rows.size() > 25);
  }

  @PostMapping("/preview")
  @Transactional(
      readOnly = true,
      isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
  public Quote preview(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID businessId,
      @Valid @RequestBody Input request) {
    auth.requireMembership(jwt, businessId, SELLERS);
    return review(businessId, normalize(request), false).quote();
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  @Transactional
  public Receipt record(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID businessId,
      @Valid @RequestBody RecordRequest request) {
    UUID actor = auth.requireMembership(jwt, businessId, SELLERS).getUser().getId();
    Input input = normalize(request.sale());
    String requestHash = fingerprint(List.of(input, request.quoteKey()));
    orders.serializeCheckoutKey("shop:" + businessId + ":" + request.requestKey());
    var prior =
        db.queryForList(
            "select order_id,request_hash from shop_sale where business_id=? and request_key=?",
            businessId,
            request.requestKey());
    if (!prior.isEmpty()) {
      if (!requestHash.equals(prior.getFirst().get("request_hash")))
        throw conflict("SALE_KEY_REUSED");
      return receipt(businessId, (UUID) prior.getFirst().get("order_id"));
    }
    Reviewed reviewed = review(businessId, input, true);
    Quote quote = reviewed.quote();
    if (!quote.quoteKey().equals(request.quoteKey())) throw conflict("SALE_CHANGED");
    CustomerOrder order =
        new CustomerOrder(
            businessId,
            "KB-" + UUID.randomUUID().toString().substring(0, 12).toUpperCase(Locale.ROOT),
            TrackingTokenHash.hash(UUID.randomUUID().toString() + UUID.randomUUID()),
            input.customerName(),
            input.phone(),
            "PICKUP",
            null,
            input.note().isEmpty() ? null : input.note(),
            quote.total());
    order.completeShopSale();
    orders.saveAndFlush(order);
    for (int i = 0; i < quote.lines().size(); i++) {
      QuoteLine line = quote.lines().get(i);
      reviewed.products().get(i).decreaseStock(line.quantity());
      CustomerOrderItem item =
          items.saveAndFlush(
              new CustomerOrderItem(
                  businessId,
                  order.getId(),
                  line.productId(),
                  line.name(),
                  line.unitPrice(),
                  line.quantity()));
      if (line.kind() != null)
        commission(businessId, order.getId(), item, reviewed.agent(), line, actor);
    }
    for (String[] event :
        List.of(
            new String[] {"ORDER", "COMPLETED"},
            new String[] {"PAYMENT", "VERIFIED"},
            new String[] {"FULFILMENT", "COMPLETED"})) {
      events.save(new OrderStatusEvent(order.getId(), businessId, event[0], null, event[1], actor));
    }
    try {
      db.update(
          """
          insert into shop_sale(business_id,order_id,request_key,request_hash,payment_method,payment_reference,agent_code,recorded_by)
          values(?,?,?,?,?,?,?,?)
          """,
          businessId,
          order.getId(),
          request.requestKey(),
          requestHash,
          input.paymentMethod(),
          input.paymentReference(),
          reviewed.agent() == null ? null : reviewed.agent().code(),
          actor);
    } catch (DataIntegrityViolationException exception) {
      throw conflict("PAYMENT_REFERENCE_USED");
    }
    return receipt(businessId, order.getId());
  }

  @GetMapping("/{orderId}")
  @Transactional(readOnly = true)
  public Receipt get(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID businessId, @PathVariable UUID orderId) {
    auth.requireMembership(jwt, businessId, Set.of(BusinessRole.values()));
    return receipt(businessId, orderId);
  }

  private Receipt receipt(UUID business, UUID order) {
    return db
        .query(
            """
            select o.id,o.reference,o.public_status_key,o.total_amount,s.payment_method,s.payment_reference,s.agent_code,
              coalesce(nullif(u.display_name,''),'—'),s.recorded_at,
              coalesce((select sum(original_amount) from agent_commission where order_id=o.id),0)
            from shop_sale s join customer_order o on o.id=s.order_id join user_account u on u.id=s.recorded_by
            where s.business_id=? and s.order_id=?
            """,
            (rs, n) ->
                new Receipt(
                    rs.getObject(1, UUID.class),
                    rs.getString(2),
                    "/order-status/" + rs.getObject(3),
                    rs.getBigDecimal(4),
                    rs.getString(5),
                    rs.getString(6),
                    rs.getString(7),
                    rs.getString(8),
                    rs.getTimestamp(9).toInstant(),
                    rs.getBigDecimal(10)),
            business,
            order)
        .stream()
        .findFirst()
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }

  private Reviewed review(UUID business, Input input, boolean lock) {
    List<Product> selected = new ArrayList<>();
    List<QuoteLine> lines = new ArrayList<>();
    Set<UUID> ids = new HashSet<>();
    // Use the same lock order as online checkout. Promotion edits also lock the product row.
    for (Selection selection : input.items()) {
      if (!ids.add(selection.productId())) throw bad("DUPLICATE_PRODUCT");
      Product product =
          (lock
                  ? products.findForUpdate(selection.productId(), business)
                  : products.findByIdAndBusinessId(selection.productId(), business))
              .filter(p ->
                  !p.isArchived()
                      && !p.isModerated()
                      && p.getStockQuantity() >= selection.quantity())
              .orElseThrow(() -> conflict("STOCK_UNAVAILABLE"));
      selected.add(product);
    }
    Agent agent = null;
    if (!input.agentCode().isEmpty()) {
      var agents =
          db.query(
              """
              select a.user_id,coalesce(nullif(u.display_name,''),a.sales_code),a.sales_code,a.payout_phone
              from agent_profile a join user_account u on u.id=a.user_id
              where ? IN (a.sales_code,a.legacy_sales_code) and u.status='ACTIVE'
                and not exists(select 1 from business_membership m where m.business_id=? and m.user_id=a.user_id)
              """
                  + (lock ? " for share of a,u" : ""),
              (rs, n) ->
                  new Agent(
                      rs.getObject(1, UUID.class),
                      rs.getString(2),
                      rs.getString(3),
                      rs.getString(4)),
              input.agentCode(),
              business);
      agent = agents.stream().findFirst().orElseThrow(() -> invalid("AGENT_UNAVAILABLE"));
      String phone = input.phone().replaceAll("[^0-9]", "");
      String own = agent.phone().substring(1);
      if (phone.equals(own) || phone.equals("00" + own) || phone.equals(own.substring(3)))
        throw invalid("SELF_PURCHASE");
    }
    BigDecimal total = BigDecimal.ZERO, commission = BigDecimal.ZERO;
    for (int index = 0; index < selected.size(); index++) {
      Product p = selected.get(index);
      int quantity = input.items().get(index).quantity();
      BigDecimal subtotal = p.getPrice().multiply(BigDecimal.valueOf(quantity));
      String kind = null, conditions = "";
      BigDecimal value = null, earning = BigDecimal.ZERO;
      if (agent != null) {
        var promotions =
            db.queryForList(
                "select kind,value,conditions from product_promotion where product_id=? and enabled and (kind<>'FIXED' or value<=?)",
                p.getId(),
                p.getPrice());
        if (!promotions.isEmpty()) {
          var promotion = promotions.getFirst();
          kind = (String) promotion.get("kind");
          value = (BigDecimal) promotion.get("value");
          conditions = (String) promotion.get("conditions");
          earning =
              ("FIXED".equals(kind)
                      ? value.multiply(BigDecimal.valueOf(quantity))
                      : subtotal.multiply(value).divide(BigDecimal.valueOf(100)))
                  .setScale(0, RoundingMode.HALF_UP)
                  .min(subtotal.setScale(0, RoundingMode.DOWN));
        }
      }
      total = total.add(subtotal);
      commission = commission.add(earning);
      lines.add(
          new QuoteLine(
              p.getId(),
              p.getName(),
              p.getPrice(),
              quantity,
              subtotal,
              earning,
              kind,
              value,
              conditions));
    }
    if (agent != null && lines.stream().noneMatch(line -> line.kind() != null))
      throw invalid("AGENT_NO_ELIGIBLE_PRODUCTS");
    String hash =
        fingerprint(
            Arrays.asList(input, lines, total, commission, agent == null ? null : agent.id()));
    return new Reviewed(
        new Quote(
            lines,
            total,
            commission,
            agent == null ? null : agent.name(),
            agent == null ? null : agent.code(),
            hash),
        selected,
        agent);
  }

  private void commission(
      UUID business, UUID order, CustomerOrderItem item, Agent agent, QuoteLine line, UUID actor) {
    byte[] random = new byte[32];
    RANDOM.nextBytes(random);
    String token =
        db.queryForObject(
            """
            insert into referral_link(agent_id,product_id,token) values(?,?,?)
            on conflict(agent_id,product_id) do update set agent_id=excluded.agent_id returning token
            """,
            String.class,
            agent.id(),
            line.productId(),
            Base64.getUrlEncoder().withoutPadding().encodeToString(random));
    UUID id = UUID.randomUUID();
    db.update(
        """
        insert into agent_commission(id,business_id,order_id,order_item_id,product_id,agent_id,token,clicked_at,kind,value,conditions,quantity,basis,original_amount,amount,status)
        values(?,?,?,?,?,?,?,now(),?,?,?,?,?,?,?,?)
        """,
        id,
        business,
        order,
        item.getId(),
        line.productId(),
        agent.id(),
        token,
        line.kind(),
        line.value(),
        line.conditions(),
        line.quantity(),
        line.total(),
        line.commission(),
        line.commission(),
        line.commission().signum() > 0 ? "PAYABLE" : "REVERSED");
    db.update(
        "insert into commission_event(commission_id,status,amount,actor_id,reason) values(?,?,?,?,?)",
        id,
        line.commission().signum() > 0 ? "PAYABLE" : "REVERSED",
        line.commission(),
        actor,
        "SHOP_SALE");
  }

  private Input normalize(Input input) {
    String method = input.paymentMethod();
    String reference = clean(input.paymentReference());
    if (!"CASH".equals(method) && reference.isEmpty()) throw bad("PAYMENT_REFERENCE_REQUIRED");
    return new Input(
        input.items().stream().sorted(Comparator.comparing(Selection::productId)).toList(),
        method,
        reference,
        clean(input.customerName()),
        clean(input.phone()),
        clean(input.note()),
        clean(input.agentCode()).toUpperCase(Locale.ROOT));
  }

  private String clean(String value) {
    return value == null ? "" : value.strip();
  }

  private String fingerprint(Object value) {
    return TrackingTokenHash.hash(mapper.writeValueAsBytes(value));
  }

  private static ResponseStatusException bad(String code) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, code);
  }

  private static ResponseStatusException invalid(String code) {
    return new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, code);
  }

  private static ResponseStatusException conflict(String code) {
    return new ResponseStatusException(HttpStatus.CONFLICT, code);
  }
}
