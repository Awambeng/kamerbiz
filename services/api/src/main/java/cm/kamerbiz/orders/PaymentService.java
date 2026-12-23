package cm.kamerbiz.orders;

import cm.kamerbiz.business.BusinessAccount;
import cm.kamerbiz.business.BusinessAccountRepository;
import cm.kamerbiz.business.BusinessMembershipAuthorizationService;
import cm.kamerbiz.business.BusinessRole;
import cm.kamerbiz.catalog.ProductImageValidator;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

@Service
public class PaymentService {
  private static final Logger LOGGER = LoggerFactory.getLogger(PaymentService.class);
  private static final Set<BusinessRole> VIEWERS = Set.of(BusinessRole.values());
  private static final Set<BusinessRole> EDITORS = Set.of(BusinessRole.OWNER, BusinessRole.MANAGER);
  private static final long MAX_EVIDENCE_SIZE = 5L * 1024 * 1024;
  private final ProductImageValidator imageValidator = new ProductImageValidator();
  private final BusinessAccountRepository businesses;
  private final VendorPaymentMethodRepository methods;
  private final PaymentSubmissionRepository submissions;
  private final PaymentReviewRepository reviews;
  private final CustomerOrderRepository orders;
  private final OrderStatusEventRepository events;
  private final BusinessMembershipAuthorizationService authorization;
  private final S3Client storage;
  private final String bucket;

  public PaymentService(
      BusinessAccountRepository businesses,
      VendorPaymentMethodRepository methods,
      PaymentSubmissionRepository submissions,
      PaymentReviewRepository reviews,
      CustomerOrderRepository orders,
      OrderStatusEventRepository events,
      BusinessMembershipAuthorizationService authorization,
      S3Client storage,
      @Value("${app.storage.payment-evidence-bucket}") String bucket) {
    this.businesses = businesses;
    this.methods = methods;
    this.submissions = submissions;
    this.reviews = reviews;
    this.orders = orders;
    this.events = events;
    this.authorization = authorization;
    this.storage = storage;
    this.bucket = bucket;
  }

  @Transactional(readOnly = true)
  public List<PaymentMethodView> publicMethods(String slug) {
    BusinessAccount business =
        businesses
            .findBySlug(slug)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    return methods.findAllByBusinessIdAndEnabledTrueOrderByMethodType(business.getId()).stream()
        .map(method ->
            new PaymentMethodView(
                method.getId(),
                method.getMethodType(),
                null,
                null,
                true,
                method.getWithdrawalFee()))
        .toList();
  }

  @Transactional
  public PaymentMethodView saveMethod(
      Jwt jwt,
      UUID businessId,
      String type,
      String recipientName,
      String paymentNumber,
      boolean enabled) {
    return saveMethod(
        jwt, businessId, type, recipientName, paymentNumber, enabled, java.math.BigDecimal.ZERO);
  }

  @Transactional
  public PaymentMethodView saveMethod(
      Jwt jwt,
      UUID businessId,
      String type,
      String recipientName,
      String paymentNumber,
      boolean enabled,
      java.math.BigDecimal withdrawalFee) {
    authorization.requireMembership(jwt, businessId, Set.of(BusinessRole.OWNER));
    String normalized = type == null ? "" : type.trim().toUpperCase(java.util.Locale.ROOT);
    if (!Set.of("MTN_MOMO", "ORANGE_MONEY").contains(normalized)
        || recipientName == null
        || recipientName.isBlank()
        || recipientName.length() > 160
        || paymentNumber == null
        || paymentNumber.length() > 32
        || !paymentNumber.trim().replace(" ", "").matches("[+]?[0-9]{8,15}")) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid payment method details.");
    }
    VendorPaymentMethod method =
        methods.findAllByBusinessIdOrderByMethodType(businessId).stream()
            .filter(item -> item.getMethodType().equals(normalized))
            .findFirst()
            .orElseGet(() ->
                methods.save(
                    new VendorPaymentMethod(
                        businessId, normalized, recipientName.trim(), paymentNumber.trim())));
    method.setWithdrawalFee(withdrawalFee == null ? java.math.BigDecimal.ZERO : withdrawalFee);
    method.update(recipientName.trim(), paymentNumber.trim(), enabled);
    return new PaymentMethodView(
        method.getId(),
        method.getMethodType(),
        method.getRecipientName(),
        method.getPaymentNumber(),
        method.isEnabled(),
        method.getWithdrawalFee());
  }

  @Transactional(readOnly = true)
  public List<PaymentMethodView> vendorMethods(Jwt jwt, UUID businessId) {
    authorization.requireMembership(jwt, businessId, VIEWERS);
    return methods.findAllByBusinessIdOrderByMethodType(businessId).stream()
        .map(method ->
            new PaymentMethodView(
                method.getId(),
                method.getMethodType(),
                method.getRecipientName(),
                method.getPaymentNumber(),
                method.isEnabled(),
                method.getWithdrawalFee()))
        .toList();
  }

  @Transactional
  public PaymentSubmissionView submit(
      String token, UUID methodId, String reference, MultipartFile evidence) {
    CustomerOrder order =
        orders
            .findForUpdateByTrackingTokenHash(TrackingTokenHash.hash(token))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    if (!"NEW".equals(order.getOrderStatus())
        || "VERIFIED".equals(order.getPaymentStatus())
        || order.reservationExpiredAt(Instant.now())) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "This order is no longer awaiting payment.");
    }
    List<PaymentSubmission> previousAttempts =
        submissions.findAllByOrderIdOrderByAttemptNumberDesc(order.getId());
    if (!previousAttempts.isEmpty() && "SUBMITTED".equals(previousAttempts.get(0).getStatus())) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "Your payment is already awaiting vendor verification.");
    }
    VendorPaymentMethod method =
        methods
            .findByIdAndBusinessId(methodId, order.getBusinessId())
            .filter(option ->
                order.hasCheckoutReservation()
                    ? option.getId().equals(order.getCheckoutPaymentMethodId())
                    : option.isEnabled())
            .orElseThrow(() ->
                new ResponseStatusException(HttpStatus.BAD_REQUEST, "Payment method unavailable."));
    String transactionReference =
        reference == null || reference.isBlank() ? null : reference.trim();
    if (transactionReference != null && transactionReference.length() > 120) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Transaction reference is too long.");
    }
    if (transactionReference == null && (evidence == null || evidence.isEmpty())) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Enter a transaction reference or attach a receipt.");
    }

    int attempt = submissions.findLastAttempt(order.getId()) + 1;
    StoredEvidence receipt =
        evidence == null || evidence.isEmpty() ? null : storeEvidence(order, evidence);
    PaymentSubmission submission =
        new PaymentSubmission(
            order.getBusinessId(),
            order.getId(),
            method.getId(),
            attempt,
            order.getTotalAmount(),
            transactionReference,
            receipt == null ? null : receipt.key());
    if (receipt != null) submission.recordEvidenceDigest(receipt.sha256());
    submission = submissions.save(submission);
    order.updatePaymentStatus("SUBMITTED");
    return view(submission, method, order, false);
  }

  private record StoredEvidence(String key, String sha256) {}

  private StoredEvidence storeEvidence(CustomerOrder order, MultipartFile evidence) {
    validateEvidence(evidence);
    byte[] bytes;
    try {
      bytes = evidence.getBytes();
    } catch (IOException exception) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Payment evidence could not be read.");
    }
    String mediaType = detectImage(bytes);
    String key =
        "businesses/"
            + order.getBusinessId()
            + "/payments/"
            + order.getId()
            + "/"
            + UUID.randomUUID();
    storage.putObject(
        PutObjectRequest.builder()
            .bucket(bucket)
            .key(key)
            .contentType(mediaType)
            .metadata(Map.of("business-id", order.getBusinessId().toString()))
            .build(),
        RequestBody.fromBytes(bytes));
    if (TransactionSynchronizationManager.isSynchronizationActive()) {
      TransactionSynchronizationManager.registerSynchronization(
          new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
              if (status != STATUS_ROLLED_BACK) return;
              try {
                storage.deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(key).build());
              } catch (RuntimeException exception) {
                LOGGER.warn("Could not remove a rolled-back payment receipt", exception);
              }
            }
          });
    }
    return new StoredEvidence(key, TrackingTokenHash.hash(bytes));
  }

  @Transactional(readOnly = true)
  public List<PaymentMethodView> methodsForOrder(String token) {
    CustomerOrder order =
        orders
            .findByTrackingTokenHash(TrackingTokenHash.hash(token))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    if (!"NEW".equals(order.getOrderStatus())
        || order.reservationExpiredAt(Instant.now())
        || Set.of("VERIFIED", "SUBMITTED").contains(order.getPaymentStatus())) return List.of();
    if (order.hasCheckoutReservation()) {
      return methods
          .findByIdAndBusinessId(order.getCheckoutPaymentMethodId(), order.getBusinessId())
          .map(method ->
              new PaymentMethodView(
                  method.getId(),
                  method.getMethodType(),
                  order.getCheckoutRecipientName(),
                  order.getCheckoutPaymentNumber()))
          .stream()
          .toList();
    }
    return methods
        .findAllByBusinessIdAndEnabledTrueOrderByMethodType(order.getBusinessId())
        .stream()
        .map(method ->
            new PaymentMethodView(
                method.getId(),
                method.getMethodType(),
                method.getRecipientName(),
                method.getPaymentNumber()))
        .toList();
  }

  @Transactional(readOnly = true)
  public PaymentTrackingView track(String token) {
    CustomerOrder order =
        orders
            .findByTrackingTokenHash(TrackingTokenHash.hash(token))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    List<PaymentSubmission> history =
        submissions.findAllByOrderIdOrderByAttemptNumberDesc(order.getId());
    PaymentSubmission latest = history.isEmpty() ? null : history.get(0);
    return new PaymentTrackingView(
        order.getPaymentStatus(),
        latest == null ? null : latest.getRejectionReason(),
        history.size(),
        order.getTotalAmount());
  }

  @Transactional(readOnly = true)
  public List<PaymentSubmissionView> list(Jwt jwt, UUID businessId) {
    authorization.requireMembership(jwt, businessId, VIEWERS);
    return vendorPayments(
        businessId, submissions.findAllByBusinessIdOrderBySubmittedAtDesc(businessId));
  }

  @Transactional(readOnly = true)
  public VendorPage<PaymentSubmissionView> page(Jwt jwt, UUID businessId, int page) {
    return page(jwt, businessId, page, null);
  }

  @Transactional(readOnly = true)
  public VendorPage<PaymentSubmissionView> page(Jwt jwt, UUID businessId, int page, UUID focus) {
    return page(jwt, businessId, page, focus, "", "");
  }

  @Transactional(readOnly = true)
  public VendorPage<PaymentSubmissionView> page(
      Jwt jwt, UUID businessId, int page, UUID focus, String search, String status) {
    authorization.requireMembership(jwt, businessId, VIEWERS);
    var request = VendorPage.request(page);
    var result =
        focus == null
            ? submissions.findVendorQueue(businessId, VendorPage.search(search), status, request)
            : submissions.findAllByBusinessIdAndOrderIdOrderByAttemptNumberDesc(
                businessId, focus, request);
    return new VendorPage<>(vendorPayments(businessId, result.getContent()), result.hasNext());
  }

  private List<PaymentSubmissionView> vendorPayments(
      UUID businessId, List<PaymentSubmission> paymentSubmissions) {
    if (paymentSubmissions.isEmpty()) return List.of();
    Map<UUID, VendorPaymentMethod> methodsById =
        methods.findAllByBusinessIdOrderByMethodType(businessId).stream()
            .collect(Collectors.toMap(VendorPaymentMethod::getId, Function.identity()));
    Map<UUID, CustomerOrder> ordersById =
        orders
            .findAllByIdInAndBusinessId(
                paymentSubmissions.stream().map(PaymentSubmission::getOrderId).distinct().toList(),
                businessId)
            .stream()
            .collect(Collectors.toMap(CustomerOrder::getId, Function.identity()));
    Set<UUID> duplicates =
        submissions.findDuplicateEvidenceIds(
            businessId, paymentSubmissions.stream().map(PaymentSubmission::getId).toList());
    return paymentSubmissions.stream()
        .flatMap(item -> {
          VendorPaymentMethod method = methodsById.get(item.getPaymentMethodId());
          CustomerOrder order = ordersById.get(item.getOrderId());
          if (method == null || order == null) {
            LOGGER.warn(
                "Skipping payment submission {} because its {} is missing",
                item.getId(),
                method == null ? "payment method" : "order");
            return Stream.empty();
          }
          return Stream.of(view(item, method, order, duplicates.contains(item.getId())));
        })
        .toList();
  }

  @Transactional
  public PaymentSubmissionView review(
      Jwt jwt, UUID businessId, UUID submissionId, String decision, String reason) {
    var actor = authorization.requireMembership(jwt, businessId, EDITORS);
    String normalized = decision == null ? "" : decision.trim().toUpperCase(java.util.Locale.ROOT);
    if (!Set.of("VERIFIED", "REJECTED").contains(normalized))
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Decision must be VERIFIED or REJECTED.");
    if (reason != null && reason.length() > 500)
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Reason must not exceed 500 characters.");
    if ("REJECTED".equals(normalized) && (reason == null || reason.isBlank()))
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "A reason is required to reject payment.");
    PaymentSubmission submission =
        submissions
            .findForUpdate(submissionId, businessId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    if (!"SUBMITTED".equals(submission.getStatus())) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "This payment has already been reviewed.");
    }
    CustomerOrder order =
        orders
            .findForUpdate(submission.getOrderId(), businessId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    if (!"NEW".equals(order.getOrderStatus())) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "This order can no longer be reviewed for payment.");
    }
    submission.review(
        normalized, "REJECTED".equals(normalized) ? reason.trim() : null, actor.getUser().getId());
    order.updatePaymentStatus(normalized);
    if ("REJECTED".equals(normalized)) {
      order.extendRejectedReservation(Instant.now().plus(OrderService.CHECKOUT_HOLD));
    }
    if ("VERIFIED".equals(normalized) && order.hasCheckoutReservation()) {
      order.accept();
      events.save(
          new OrderStatusEvent(
              order.getId(), businessId, "ORDER", "NEW", "ACCEPTED", actor.getUser().getId()));
    }
    reviews.save(
        new PaymentReview(
            businessId,
            submissionId,
            actor.getUser().getId(),
            normalized,
            "REJECTED".equals(normalized) ? reason.trim() : null));
    VendorPaymentMethod method =
        methods.findByIdAndBusinessId(submission.getPaymentMethodId(), businessId).orElseThrow();
    return view(
        submission,
        method,
        order,
        submissions
            .findDuplicateEvidenceIds(businessId, List.of(submissionId))
            .contains(submissionId));
  }

  @Transactional(readOnly = true)
  public Evidence evidence(Jwt jwt, UUID businessId, UUID submissionId) {
    authorization.requireMembership(jwt, businessId, VIEWERS);
    PaymentSubmission submission =
        submissions
            .findByIdAndBusinessId(submissionId, businessId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    if (submission.getEvidenceObjectKey() == null) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
    ResponseBytes<GetObjectResponse> result =
        storage.getObjectAsBytes(
            GetObjectRequest.builder()
                .bucket(bucket)
                .key(submission.getEvidenceObjectKey())
                .build());
    return new Evidence(result.response().contentType(), result.asByteArray());
  }

  private PaymentSubmissionView view(
      PaymentSubmission item,
      VendorPaymentMethod method,
      CustomerOrder order,
      boolean duplicateEvidence) {
    return new PaymentSubmissionView(
        item.getId(),
        item.getOrderId(),
        order.getReference(),
        item.getAttemptNumber(),
        method.getMethodType(),
        order.hasCheckoutReservation()
            ? order.getCheckoutRecipientName()
            : method.getRecipientName(),
        order.hasCheckoutReservation()
            ? order.getCheckoutPaymentNumber()
            : method.getPaymentNumber(),
        item.getAmount(),
        item.getTransactionReference(),
        item.getEvidenceObjectKey() != null,
        item.getStatus(),
        item.getRejectionReason(),
        item.getSubmittedAt(),
        duplicateEvidence);
  }

  private void validateEvidence(MultipartFile file) {
    if (file == null || file.isEmpty() || file.getSize() > MAX_EVIDENCE_SIZE) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Upload an image up to 5 MB.");
    }
  }

  private String detectImage(byte[] bytes) {
    String mediaType;
    if (bytes.length >= 3
        && (bytes[0] & 255) == 255
        && (bytes[1] & 255) == 216
        && (bytes[2] & 255) == 255) {
      mediaType = "image/jpeg";
    } else if (bytes.length >= 8
        && bytes[0] == (byte) 0x89
        && bytes[1] == 0x50
        && bytes[2] == 0x4e
        && bytes[3] == 0x47) {
      mediaType = "image/png";
    } else if (bytes.length >= 12
        && bytes[0] == 'R'
        && bytes[1] == 'I'
        && bytes[2] == 'F'
        && bytes[3] == 'F'
        && bytes[8] == 'W'
        && bytes[9] == 'E'
        && bytes[10] == 'B'
        && bytes[11] == 'P') {
      mediaType = "image/webp";
    } else {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Only JPEG, PNG and WebP evidence is supported.");
    }
    try {
      imageValidator.validate(bytes, mediaType);
    } catch (IllegalArgumentException exception) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Payment evidence is not a valid image.");
    }
    return mediaType;
  }

  public record PaymentMethodView(
      UUID id,
      String type,
      String recipientName,
      String paymentNumber,
      boolean enabled,
      java.math.BigDecimal withdrawalFee) {
    public PaymentMethodView(
        UUID id, String type, String recipientName, String paymentNumber, boolean enabled) {
      this(id, type, recipientName, paymentNumber, enabled, java.math.BigDecimal.ZERO);
    }

    public PaymentMethodView(UUID id, String type, String recipientName, String paymentNumber) {
      this(id, type, recipientName, paymentNumber, true);
    }
  }

  public record PaymentSubmissionView(
      UUID id,
      UUID orderId,
      String orderReference,
      int attempt,
      String method,
      String recipientName,
      String paymentNumber,
      java.math.BigDecimal amount,
      String transactionReference,
      boolean hasEvidence,
      String status,
      String rejectionReason,
      java.time.Instant submittedAt,
      boolean duplicateEvidence) {}

  public record PaymentTrackingView(
      String status, String rejectionReason, int attempts, java.math.BigDecimal amount) {}

  public record Evidence(String contentType, byte[] bytes) {}
}
