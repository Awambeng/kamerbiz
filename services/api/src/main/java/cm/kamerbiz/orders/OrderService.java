package cm.kamerbiz.orders;

import cm.kamerbiz.agents.AgentNetworkService;
import cm.kamerbiz.business.BusinessAccount;
import cm.kamerbiz.business.BusinessAccountRepository;
import cm.kamerbiz.business.BusinessMembershipAuthorizationService;
import cm.kamerbiz.business.BusinessRole;
import cm.kamerbiz.catalog.Product;
import cm.kamerbiz.catalog.ProductRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class OrderService {
  private static final Set<BusinessRole> VIEWERS = Set.of(BusinessRole.values());
  private static final Set<BusinessRole> EDITORS =
      Set.of(BusinessRole.OWNER, BusinessRole.MANAGER, BusinessRole.STAFF);
  private static final SecureRandom RANDOM = new SecureRandom();
  static final Duration CHECKOUT_HOLD = Duration.ofMinutes(15);
  static final int MAX_OPEN_HOLDS = 3;

  private final AgentNetworkService agentNetwork;
  private final BusinessAccountRepository businesses;
  private final ProductRepository products;
  private final CustomerOrderRepository orders;
  private final CustomerOrderItemRepository items;
  private final OrderStatusEventRepository events;
  private final VendorPaymentMethodRepository paymentMethods;
  private final BusinessMembershipAuthorizationService authorization;

  public OrderService(
      BusinessAccountRepository businesses,
      ProductRepository products,
      CustomerOrderRepository orders,
      CustomerOrderItemRepository items,
      OrderStatusEventRepository events,
      VendorPaymentMethodRepository paymentMethods,
      BusinessMembershipAuthorizationService authorization,
      AgentNetworkService agentNetwork) {
    this.agentNetwork = agentNetwork;
    this.businesses = businesses;
    this.products = products;
    this.orders = orders;
    this.items = items;
    this.events = events;
    this.paymentMethods = paymentMethods;
    this.authorization = authorization;
  }

  @Transactional(readOnly = true)
  public StoreResponse store(String slug) {
    BusinessAccount business =
        businesses
            .findBySlug(slug)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    List<StoreProduct> visible =
        products
            .findAllByBusinessIdAndArchivedFalseAndStockQuantityGreaterThanOrderByUpdatedAtDesc(
                business.getId(), 0)
            .stream()
            .map(product ->
                new StoreProduct(
                    product.getId(),
                    product.getName(),
                    product.getDescription(),
                    product.getCategory(),
                    product.getPrice(),
                    product.getStockQuantity(),
                    product.getImageUrl(),
                    product.getImageUrls()))
            .toList();
    return new StoreResponse(
        business.getName(),
        business.getSlug(),
        business.getDescription(),
        business.getLogoUrl(),
        business.getPhone(),
        business.getWhatsapp(),
        business.getCity(),
        business.getRegion(),
        business.getDeliveryFee(),
        visible);
  }

  @Transactional
  public OrderCreated create(String slug, @Valid CreateOrderRequest request) {
    return create(slug, request, null);
  }

  @Transactional
  public OrderCreated create(String slug, @Valid CreateOrderRequest request, String browserToken) {
    BusinessAccount business =
        businesses
            .findForCheckout(slug)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    String trackingToken = request.checkoutToken() == null ? token() : request.checkoutToken();
    String trackingTokenHash = hashToken(trackingToken);
    if (request.checkoutToken() != null) orders.serializeCheckoutKey(trackingTokenHash);
    var priorOrder = orders.findByTrackingTokenHash(trackingTokenHash);
    if (priorOrder.isPresent()) {
      CustomerOrder existing = priorOrder.get();
      if (!existing.getBusinessId().equals(business.getId())
          || !existing.isUnpaidReservation()
          || existing.reservationExpiredAt(Instant.now())) {
        throw new ResponseStatusException(HttpStatus.CONFLICT, "CHECKOUT_CLOSED");
      }
      if (!matchesReservation(existing, request)) {
        throw new ResponseStatusException(HttpStatus.CONFLICT, "CHECKOUT_CHANGED");
      }
      return created(existing, trackingToken);
    }

    // One phone number keeps at most three live holds, so a fake order cannot be repeated.
    if (orders.countOpenHolds(business.getId(), request.phone().trim(), Instant.now())
        >= MAX_OPEN_HOLDS) {
      throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_PENDING_ORDERS");
    }

    if (request.items() == null || request.items().isEmpty() || request.items().size() > 50) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose at least one product.");
    }
    if (!Set.of("DELIVERY", "PICKUP").contains(request.fulfilmentMethod())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }
    boolean delivery = "DELIVERY".equals(request.fulfilmentMethod());
    if (delivery && (request.deliveryAddress() == null || request.deliveryAddress().isBlank())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Delivery address is required.");
    }

    VendorPaymentMethod method =
        paymentMethods.findAllByBusinessIdAndEnabledTrueOrderByMethodType(business.getId()).stream()
            .filter(option ->
                request.paymentMethodId() == null
                    || option.getId().equals(request.paymentMethodId()))
            .findFirst()
            .orElseThrow(() ->
                new ResponseStatusException(
                    HttpStatus.UNPROCESSABLE_ENTITY, "PAYMENT_UNAVAILABLE"));

    Set<UUID> ids = new HashSet<>();
    BigDecimal total = delivery ? business.getDeliveryFee() : BigDecimal.ZERO;
    List<OrderLine> sortedLines =
        request.items().stream().sorted(Comparator.comparing(OrderLine::productId)).toList();
    List<Product> selected = new ArrayList<>();
    for (OrderLine line : sortedLines) {
      if (line.quantity() < 1 || line.quantity() > 100 || !ids.add(line.productId())) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid order items.");
      }
      Product product =
          products
              .findForUpdate(line.productId(), business.getId())
              .filter(item ->
                  !item.isArchived()
                      && !item.isModerated()
                      && item.getStockQuantity() >= line.quantity())
              .orElseThrow(
                  () -> new ResponseStatusException(HttpStatus.CONFLICT, "STOCK_UNAVAILABLE"));
      total = total.add(product.getPrice().multiply(BigDecimal.valueOf(line.quantity())));
      selected.add(product);
    }
    if (request.expectedTotal() != null && total.compareTo(request.expectedTotal()) != 0) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "TOTAL_CHANGED");
    }

    String reference =
        "KB-" + UUID.randomUUID().toString().substring(0, 12).toUpperCase(Locale.ROOT);
    CustomerOrder order =
        new CustomerOrder(
            business.getId(),
            reference,
            trackingTokenHash,
            request.customerName().trim(),
            request.phone().trim(),
            request.fulfilmentMethod(),
            delivery ? clean(request.deliveryAddress()) : null,
            clean(request.note()),
            total);
    order.reserveUntil(Instant.now().plus(CHECKOUT_HOLD), method);
    orders.save(order);
    events.save(new OrderStatusEvent(order.getId(), business.getId(), "ORDER", null, "NEW", null));
    for (int index = 0; index < selected.size(); index++) {
      Product product = selected.get(index);
      int quantity = sortedLines.get(index).quantity();
      product.decreaseStock(quantity);
      items.save(
          new CustomerOrderItem(
              business.getId(),
              order.getId(),
              product.getId(),
              product.getName(),
              product.getPrice(),
              quantity));
    }
    if (browserToken != null) {
      items.flush();
      agentNetwork.attribute(order.getId(), browserToken);
    }
    return created(order, trackingToken);
  }

  private boolean matchesReservation(CustomerOrder order, CreateOrderRequest request) {
    if (!order.getCustomerName().equals(clean(request.customerName()))
        || !order.getPhone().equals(clean(request.phone()))
        || !order.getFulfilmentMethod().equals(request.fulfilmentMethod())
        || !java.util.Objects.equals(
            order.getDeliveryAddress(),
            "DELIVERY".equals(request.fulfilmentMethod()) ? clean(request.deliveryAddress()) : null)
        || !java.util.Objects.equals(order.getCustomerNote(), clean(request.note()))
        || (request.paymentMethodId() != null
            && !request.paymentMethodId().equals(order.getCheckoutPaymentMethodId()))
        || (request.expectedTotal() != null
            && request.expectedTotal().compareTo(order.getTotalAmount()) != 0)) {
      return false;
    }
    var reserved =
        items.findAllByOrderId(order.getId()).stream()
            .map(item -> new OrderLine(item.getProductId(), item.getQuantity()))
            .sorted(Comparator.comparing(OrderLine::productId))
            .toList();
    return reserved.equals(
        request.items().stream().sorted(Comparator.comparing(OrderLine::productId)).toList());
  }

  private OrderCreated created(CustomerOrder order, String token) {
    return new OrderCreated(
        order.getReference(),
        "/track/" + token,
        order.publicStatusUrl(),
        order.getTotalAmount(),
        order.getReservationExpiresAt(),
        Instant.now(),
        order.getCreatedAt(),
        order.getWithdrawalFee());
  }

  @Transactional
  public void cancelReservation(String token) {
    CustomerOrder order =
        orders
            .findForUpdateByTrackingTokenHash(hashToken(token))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    if ("CANCELLED".equals(order.getOrderStatus()) || "EXPIRED".equals(order.getOrderStatus()))
      return;
    if (!order.isUnpaidReservation()) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "CHECKOUT_CLOSED");
    }
    releaseReservation(
        order, order.reservationExpiredAt(Instant.now()) ? "EXPIRED" : "CANCELLED", null);
  }

  @Transactional
  public void expireReservation(UUID id, Instant cutoff) {
    orders
        .findReservationForUpdate(id)
        .filter(order -> order.reservationExpiredAt(cutoff))
        .ifPresent(order -> releaseReservation(order, "EXPIRED", null));
  }

  private void releaseReservation(CustomerOrder order, String status, UUID actorId) {
    for (CustomerOrderItem item : lockedOrderLines(order)) {
      Product product =
          products.findForUpdate(item.getProductId(), order.getBusinessId()).orElseThrow();
      product.restoreStock(item.getQuantity());
    }
    String previous = order.getOrderStatus();
    order.closeReservation(status);
    events.save(
        new OrderStatusEvent(
            order.getId(), order.getBusinessId(), "ORDER", previous, status, actorId));
  }

  @Transactional(readOnly = true)
  public TrackingResponse track(String token) {
    CustomerOrder order =
        orders
            .findByTrackingTokenHash(hashToken(token))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    return statusResponse(order);
  }

  @Transactional(readOnly = true)
  public ReceiptResponse receipt(String token) {
    CustomerOrder order =
        orders
            .findByTrackingTokenHash(hashToken(token))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    if ("UNPAID".equals(order.getPaymentStatus()))
      throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    BusinessAccount business = businesses.findById(order.getBusinessId()).orElseThrow();
    var lines = items.findAllByOrderId(order.getId());
    BigDecimal subtotal =
        lines.stream()
            .map(CustomerOrderItem::getLineTotal)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    return new ReceiptResponse(
        business.getName(),
        business.getSlug(),
        order.getReference(),
        order.getTotalAmount(),
        order.getCreatedAt(),
        order.getCustomerName(),
        order.getTotalAmount().subtract(subtotal).subtract(order.getWithdrawalFee()),
        order.getWithdrawalFee(),
        order.publicStatusUrl(),
        lines.stream()
            .map(item ->
                new OrderItemResponse(
                    item.getId(),
                    item.getProductName(),
                    item.getUnitPrice(),
                    item.getQuantity(),
                    item.getLineTotal()))
            .toList());
  }

  @Transactional(readOnly = true)
  public TrackingResponse sharedStatus(UUID key) {
    return statusResponse(
        orders
            .findByPublicStatusKey(key)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND)));
  }

  private TrackingResponse statusResponse(CustomerOrder order) {
    return new TrackingResponse(
        order.getReference(),
        order.reservationExpiredAt(Instant.now()) ? "EXPIRED" : order.getOrderStatus(),
        order.getFulfilmentStatus(),
        order.getPaymentStatus(),
        order.getReservationExpiresAt(),
        order.getRefundedAmount(),
        businesses.findById(order.getBusinessId()).orElseThrow().getSlug());
  }

  @Transactional(readOnly = true)
  public List<VendorOrderResponse> list(Jwt jwt, UUID businessId) {
    authorization.requireMembership(jwt, businessId, VIEWERS);
    return vendorOrders(orders.findAllByBusinessIdOrderByCreatedAtDesc(businessId));
  }

  @Transactional(readOnly = true)
  public VendorPage<VendorOrderResponse> page(Jwt jwt, UUID businessId, int page) {
    return page(jwt, businessId, page, null);
  }

  @Transactional(readOnly = true)
  public VendorPage<VendorOrderResponse> page(Jwt jwt, UUID businessId, int page, UUID focus) {
    return page(jwt, businessId, page, focus, "", "");
  }

  @Transactional(readOnly = true)
  public VendorPage<VendorOrderResponse> page(
      Jwt jwt, UUID businessId, int page, UUID focus, String search, String status) {
    authorization.requireMembership(jwt, businessId, VIEWERS);
    if (focus != null) {
      return new VendorPage<>(
          vendorOrders(orders.findByIdAndBusinessId(focus, businessId).stream().toList()), false);
    }
    var result =
        orders.findVendorQueue(
            businessId, VendorPage.search(search), status, VendorPage.request(page));
    return new VendorPage<>(vendorOrders(result.getContent()), result.hasNext());
  }

  private List<VendorOrderResponse> vendorOrders(List<CustomerOrder> businessOrders) {
    if (businessOrders.isEmpty()) {
      return List.of();
    }
    Map<UUID, List<CustomerOrderItem>> itemsByOrder =
        items
            .findAllByOrderIdIn(businessOrders.stream().map(CustomerOrder::getId).toList())
            .stream()
            .collect(Collectors.groupingBy(CustomerOrderItem::getOrderId));
    return businessOrders.stream()
        .map(order -> vendorResponse(order, itemsByOrder.getOrDefault(order.getId(), List.of())))
        .toList();
  }

  @Transactional
  public VendorOrderResponse decide(Jwt jwt, UUID businessId, UUID orderId, String decision) {
    var actor = authorization.requireMembership(jwt, businessId, EDITORS);
    CustomerOrder order =
        orders
            .findForUpdate(orderId, businessId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    if (!"NEW".equals(order.getOrderStatus())) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "This order has already been reviewed.");
    }
    String previousStatus = order.getOrderStatus();
    if ("ACCEPT".equals(decision)) {
      if (!"VERIFIED".equals(order.getPaymentStatus())) {
        throw new ResponseStatusException(
            HttpStatus.CONFLICT, "Payment must be verified before accepting this order.");
      }
      if (!order.hasCheckoutReservation()) reserveStock(order, businessId);
      order.accept();
    } else if ("REJECT".equals(decision)) {
      if (order.hasCheckoutReservation()) {
        if (!"REJECTED".equals(order.getPaymentStatus())) {
          throw new ResponseStatusException(
              HttpStatus.CONFLICT, "Review payment before closing this order.");
        }
        releaseReservation(order, "REJECTED", actor.getUser().getId());
        return vendorResponse(order);
      }
      order.reject();
    } else {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }
    events.save(
        new OrderStatusEvent(
            order.getId(),
            businessId,
            "ORDER",
            previousStatus,
            order.getOrderStatus(),
            actor.getUser().getId()));
    return vendorResponse(order);
  }

  @Transactional
  public VendorOrderResponse fulfil(Jwt jwt, UUID businessId, UUID orderId, String status) {
    var actor = authorization.requireMembership(jwt, businessId, EDITORS);
    CustomerOrder order =
        orders
            .findForUpdate(orderId, businessId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    String previousStatus = order.getFulfilmentStatus();
    if (!order.canUpdateFulfilment(status)) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "Invalid fulfilment status transition.");
    }
    order.updateFulfilment(status);
    events.save(
        new OrderStatusEvent(
            order.getId(),
            businessId,
            "FULFILMENT",
            previousStatus,
            order.getFulfilmentStatus(),
            actor.getUser().getId()));
    return vendorResponse(order);
  }

  private void reserveStock(CustomerOrder order, UUID businessId) {
    for (CustomerOrderItem item : lockedOrderLines(order)) {
      Product product =
          products
              .findForUpdate(item.getProductId(), businessId)
              .orElseThrow(() ->
                  new ResponseStatusException(
                      HttpStatus.CONFLICT, "A product is no longer available."));
      if (product.isArchived()
          || product.isModerated()
          || product.getStockQuantity() < item.getQuantity()) {
        throw new ResponseStatusException(
            HttpStatus.CONFLICT, "There is not enough stock to accept this order.");
      }
      product.decreaseStock(item.getQuantity());
    }
  }

  private List<CustomerOrderItem> lockedOrderLines(CustomerOrder order) {
    return items.findAllByOrderId(order.getId()).stream()
        .sorted(Comparator.comparing(CustomerOrderItem::getProductId))
        .toList();
  }

  private VendorOrderResponse vendorResponse(CustomerOrder order) {
    return vendorResponse(order, items.findAllByOrderId(order.getId()));
  }

  private VendorOrderResponse vendorResponse(
      CustomerOrder order, List<CustomerOrderItem> sourceItems) {
    List<OrderItemResponse> orderItems =
        sourceItems.stream()
            .map(item ->
                new OrderItemResponse(
                    item.getId(),
                    item.getProductName(),
                    item.getUnitPrice(),
                    item.getQuantity(),
                    item.getLineTotal()))
            .toList();
    return new VendorOrderResponse(
        order.getId(),
        order.getReference(),
        order.getCustomerName(),
        order.getPhone(),
        order.getFulfilmentMethod(),
        order.getDeliveryAddress(),
        order.getCustomerNote(),
        order.getOrderStatus(),
        order.getFulfilmentStatus(),
        order.getPaymentStatus(),
        order.hasCheckoutReservation(),
        order.getTotalAmount(),
        order.getCreatedAt(),
        orderItems,
        order.publicStatusUrl(),
        order.getRefundedAmount(),
        order.getSalesChannel());
  }

  private String hashToken(String token) {
    return TrackingTokenHash.hash(token);
  }

  private String token() {
    byte[] bytes = new byte[32];
    RANDOM.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }

  private String clean(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }

  public record OrderLine(@NotNull UUID productId, @Min(1) @Max(100) int quantity) {}

  public record CreateOrderRequest(
      @NotBlank @Size(max = 160) String customerName,
      @NotBlank @Size(max = 32) String phone,
      @NotBlank String fulfilmentMethod,
      @Size(max = 1000) String deliveryAddress,
      @Size(max = 500) String note,
      @NotEmpty @Size(max = 50) List<@NotNull @Valid OrderLine> items,
      @Pattern(regexp = "[0-9a-f]{64}") String checkoutToken,
      UUID paymentMethodId,
      @Positive BigDecimal expectedTotal) {}

  public record StoreProduct(
      UUID id,
      String name,
      String description,
      String category,
      BigDecimal price,
      int stockQuantity,
      String imageUrl,
      List<String> imageUrls) {}

  public record StoreResponse(
      String name,
      String slug,
      String description,
      String logoUrl,
      String phone,
      String whatsapp,
      String city,
      String region,
      BigDecimal deliveryFee,
      List<StoreProduct> products) {}

  public record OrderCreated(
      String reference,
      String trackingUrl,
      String statusUrl,
      BigDecimal total,
      Instant reservationExpiresAt,
      Instant serverTime,
      Instant createdAt,
      BigDecimal withdrawalFee) {}

  public record TrackingResponse(
      String reference,
      String status,
      String fulfilmentStatus,
      String paymentStatus,
      Instant reservationExpiresAt,
      BigDecimal refundedAmount,
      String storeSlug) {}

  public record ReceiptResponse(
      String storeName,
      String storeSlug,
      String reference,
      BigDecimal total,
      Instant createdAt,
      String customerName,
      BigDecimal deliveryFee,
      BigDecimal withdrawalFee,
      String statusUrl,
      List<OrderItemResponse> items) {}

  public record OrderItemResponse(
      UUID id, String name, BigDecimal unitPrice, int quantity, BigDecimal total) {}

  public record VendorOrderResponse(
      UUID id,
      String reference,
      String customerName,
      String phone,
      String fulfilmentMethod,
      String deliveryAddress,
      String note,
      String status,
      String fulfilmentStatus,
      String paymentStatus,
      boolean reservedCheckout,
      BigDecimal total,
      Instant createdAt,
      List<OrderItemResponse> items,
      String statusUrl,
      BigDecimal refundedAmount,
      String channel) {}
}
