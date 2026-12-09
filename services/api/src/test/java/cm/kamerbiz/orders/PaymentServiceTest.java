package cm.kamerbiz.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import cm.kamerbiz.business.BusinessAccountRepository;
import cm.kamerbiz.business.BusinessMembership;
import cm.kamerbiz.business.BusinessMembershipAuthorizationService;
import cm.kamerbiz.business.BusinessRole;
import cm.kamerbiz.identity.UserAccount;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.server.ResponseStatusException;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

class PaymentServiceTest {
  private static final byte[] PNG =
      java.util.Base64.getDecoder()
          .decode(
              "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p5sAAAAASUVORK5CYII=");

  private BusinessAccountRepository businesses;
  private VendorPaymentMethodRepository methods;
  private PaymentSubmissionRepository submissions;
  private PaymentReviewRepository reviews;
  private CustomerOrderRepository orders;
  private BusinessMembershipAuthorizationService authorization;
  private S3Client storage;
  private PaymentService service;
  private UUID businessId;
  private CustomerOrder order;

  @BeforeEach
  void setUp() {
    businesses = mock(BusinessAccountRepository.class);
    methods = mock(VendorPaymentMethodRepository.class);
    submissions = mock(PaymentSubmissionRepository.class);
    reviews = mock(PaymentReviewRepository.class);
    orders = mock(CustomerOrderRepository.class);
    authorization = mock(BusinessMembershipAuthorizationService.class);
    storage = mock(S3Client.class);
    businessId = UUID.randomUUID();
    order =
        new CustomerOrder(
            businessId,
            "KB-12345678",
            "stored-token-hash",
            "Customer",
            "677000000",
            "PICKUP",
            null,
            null,
            new BigDecimal("24000"));
    service =
        new PaymentService(
            businesses,
            methods,
            submissions,
            reviews,
            orders,
            mock(OrderStatusEventRepository.class),
            authorization,
            storage,
            "private-payment-evidence");
  }

  @Test
  void resolvesPaymentInstructionsOnlyFromTheHashedTrackingToken() {
    String token = "customer-private-tracking-token";
    when(orders.findByTrackingTokenHash(anyString())).thenReturn(Optional.of(order));
    when(methods.findAllByBusinessIdAndEnabledTrueOrderByMethodType(businessId))
        .thenReturn(List.of());

    assertThat(service.methodsForOrder(token)).isEmpty();

    verify(orders)
        .findByTrackingTokenHash(
            org.mockito.ArgumentMatchers.argThat(
                hash -> hash != null && hash.length() == 64 && !hash.equals(token)));
  }

  @Test
  void rejectsUnknownTrackingTokensWithoutLookingUpPaymentMethods() {
    when(orders.findByTrackingTokenHash(anyString())).thenReturn(Optional.empty());

    assertThatThrownBy(() -> service.methodsForOrder("unknown-token"))
        .isInstanceOf(ResponseStatusException.class);

    verify(methods, never()).findAllByBusinessIdAndEnabledTrueOrderByMethodType(businessId);
  }

  @Test
  void submitsEvidenceUsingTheServerCalculatedOrderAmountAndOrderReference() {
    VendorPaymentMethod method =
        new VendorPaymentMethod(businessId, "MTN_MOMO", "Grace Fashion", "677000000");
    when(orders.findForUpdateByTrackingTokenHash(anyString())).thenReturn(Optional.of(order));
    when(orders.findByIdAndBusinessId(order.getId(), businessId)).thenReturn(Optional.of(order));
    when(submissions.findAllByOrderIdOrderByAttemptNumberDesc(order.getId())).thenReturn(List.of());
    when(submissions.findLastAttempt(order.getId())).thenReturn(0);
    when(methods.findByIdAndBusinessId(method.getId(), businessId)).thenReturn(Optional.of(method));
    when(submissions.save(any(PaymentSubmission.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    PaymentService.PaymentSubmissionView result =
        service.submit(
            "customer-private-token",
            method.getId(),
            "TX-123",
            new MockMultipartFile("evidence", "proof.png", "image/png", PNG));

    assertThat(result.amount()).isEqualByComparingTo("24000");
    assertThat(result.attempt()).isEqualTo(1);
    assertThat(result.orderReference()).isEqualTo("KB-12345678");
    assertThat(order.getPaymentStatus()).isEqualTo("SUBMITTED");
    verify(storage).putObject(any(PutObjectRequest.class), any(RequestBody.class));
  }

  @Test
  void preventsAnotherSubmissionWhileThePreviousAttemptIsAwaitingReview() {
    VendorPaymentMethod method =
        new VendorPaymentMethod(businessId, "MTN_MOMO", "Grace Fashion", "677000000");
    PaymentSubmission pending =
        new PaymentSubmission(
            businessId,
            order.getId(),
            method.getId(),
            1,
            new BigDecimal("24000"),
            null,
            "private/evidence");
    when(orders.findForUpdateByTrackingTokenHash(anyString())).thenReturn(Optional.of(order));
    when(submissions.findAllByOrderIdOrderByAttemptNumberDesc(order.getId()))
        .thenReturn(List.of(pending));

    assertThatThrownBy(() ->
            service.submit(
                "token",
                method.getId(),
                null,
                new MockMultipartFile("evidence", "proof.png", "image/png", PNG)))
        .isInstanceOf(ResponseStatusException.class);

    verify(storage, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
  }

  @Test
  void verifiesPaymentAndRecordsAnAuditReview() {
    Jwt jwt = jwt();
    BusinessMembership membership = membership(BusinessRole.OWNER);
    VendorPaymentMethod method =
        new VendorPaymentMethod(businessId, "ORANGE_MONEY", "Grace Fashion", "699000000");
    PaymentSubmission submission =
        new PaymentSubmission(
            businessId,
            order.getId(),
            method.getId(),
            1,
            new BigDecimal("24000"),
            "TX-123",
            "private/evidence");
    when(authorization.requireMembership(eq(jwt), eq(businessId), any())).thenReturn(membership);
    when(submissions.findForUpdate(submission.getId(), businessId))
        .thenReturn(Optional.of(submission));
    when(orders.findForUpdate(order.getId(), businessId)).thenReturn(Optional.of(order));
    when(orders.findByIdAndBusinessId(order.getId(), businessId)).thenReturn(Optional.of(order));
    when(methods.findByIdAndBusinessId(method.getId(), businessId)).thenReturn(Optional.of(method));

    PaymentService.PaymentSubmissionView result =
        service.review(jwt, businessId, submission.getId(), "VERIFIED", null);

    assertThat(result.status()).isEqualTo("VERIFIED");
    assertThat(result.orderReference()).isEqualTo("KB-12345678");
    assertThat(order.getPaymentStatus()).isEqualTo("VERIFIED");
    verify(reviews).save(any(PaymentReview.class));
  }

  @Test
  void rejectsPaymentWithAReasonAndAllowsTheOrderToReceiveAnotherAttempt() {
    Jwt jwt = jwt();
    VendorPaymentMethod method =
        new VendorPaymentMethod(businessId, "MTN_MOMO", "Grace Fashion", "677000000");
    PaymentSubmission submission =
        new PaymentSubmission(
            businessId,
            order.getId(),
            method.getId(),
            1,
            new BigDecimal("24000"),
            "TX-123",
            "private/evidence");
    when(authorization.requireMembership(eq(jwt), eq(businessId), any()))
        .thenReturn(membership(BusinessRole.MANAGER));
    when(submissions.findForUpdate(submission.getId(), businessId))
        .thenReturn(Optional.of(submission));
    when(orders.findForUpdate(order.getId(), businessId)).thenReturn(Optional.of(order));
    when(orders.findByIdAndBusinessId(order.getId(), businessId)).thenReturn(Optional.of(order));
    when(methods.findByIdAndBusinessId(method.getId(), businessId)).thenReturn(Optional.of(method));

    PaymentService.PaymentSubmissionView result =
        service.review(jwt, businessId, submission.getId(), "REJECTED", "Amount does not match.");

    assertThat(result.status()).isEqualTo("REJECTED");
    assertThat(result.rejectionReason()).isEqualTo("Amount does not match.");
    assertThat(order.getPaymentStatus()).isEqualTo("REJECTED");
    verify(reviews).save(any(PaymentReview.class));
  }

  @Test
  void returnsSpecificValidationMessagesBeforeLoadingPaymentSubmission() {
    Jwt jwt = jwt();
    when(authorization.requireMembership(eq(jwt), eq(businessId), any()))
        .thenReturn(membership(BusinessRole.OWNER));

    assertThatThrownBy(() -> service.review(jwt, businessId, UUID.randomUUID(), "INVALID", null))
        .isInstanceOf(ResponseStatusException.class)
        .hasMessageContaining("Decision must be VERIFIED or REJECTED");
    assertThatThrownBy(() -> service.review(jwt, businessId, UUID.randomUUID(), "REJECTED", " "))
        .isInstanceOf(ResponseStatusException.class)
        .hasMessageContaining("A reason is required");
    assertThatThrownBy(
            () -> service.review(jwt, businessId, UUID.randomUUID(), "VERIFIED", "x".repeat(501)))
        .isInstanceOf(ResponseStatusException.class)
        .hasMessageContaining("500 characters");
    verify(submissions, never()).findForUpdate(any(UUID.class), eq(businessId));
  }

  @Test
  void deniesEvidenceAccessWhenTheCallerIsNotAMemberOfTheRequestedBusiness() {
    Jwt jwt = jwt();
    UUID submissionId = UUID.randomUUID();
    when(authorization.requireMembership(
            eq(jwt),
            eq(businessId),
            eq(Set.of(BusinessRole.OWNER, BusinessRole.MANAGER, BusinessRole.STAFF))))
        .thenThrow(new AccessDeniedException("Business access denied."));

    assertThatThrownBy(() -> service.evidence(jwt, businessId, submissionId))
        .isInstanceOf(AccessDeniedException.class);

    verify(submissions, never()).findByIdAndBusinessId(submissionId, businessId);
  }

  @Test
  void allowsResubmissionAfterRejectionAndIncrementsTheAttemptNumber() {
    Jwt jwt = jwt();
    VendorPaymentMethod method =
        new VendorPaymentMethod(businessId, "MTN_MOMO", "Grace Fashion", "677000000");
    PaymentSubmission rejected =
        new PaymentSubmission(
            businessId,
            order.getId(),
            method.getId(),
            1,
            new BigDecimal("24000"),
            "TX-OLD",
            "private/old");
    rejected.review("REJECTED", "Incorrect amount.", UUID.randomUUID());
    order.updatePaymentStatus("REJECTED");
    when(orders.findForUpdateByTrackingTokenHash(anyString())).thenReturn(Optional.of(order));
    when(orders.findByIdAndBusinessId(order.getId(), businessId)).thenReturn(Optional.of(order));
    when(submissions.findAllByOrderIdOrderByAttemptNumberDesc(order.getId()))
        .thenReturn(List.of(rejected));
    when(submissions.findLastAttempt(order.getId())).thenReturn(1);
    when(methods.findByIdAndBusinessId(method.getId(), businessId)).thenReturn(Optional.of(method));
    when(submissions.save(any(PaymentSubmission.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    PaymentService.PaymentSubmissionView result =
        service.submit(
            "customer-private-token",
            method.getId(),
            "TX-NEW",
            new MockMultipartFile("evidence", "proof.png", "image/png", PNG));

    assertThat(result.attempt()).isEqualTo(2);
    assertThat(result.status()).isEqualTo("SUBMITTED");
    assertThat(order.getPaymentStatus()).isEqualTo("SUBMITTED");
  }

  @Test
  void rejectsInvalidEvidenceBeforeStoringTheUpload() {
    VendorPaymentMethod method =
        new VendorPaymentMethod(businessId, "MTN_MOMO", "Grace Fashion", "677000000");
    when(orders.findForUpdateByTrackingTokenHash(anyString())).thenReturn(Optional.of(order));
    when(submissions.findAllByOrderIdOrderByAttemptNumberDesc(order.getId())).thenReturn(List.of());
    when(methods.findByIdAndBusinessId(method.getId(), businessId)).thenReturn(Optional.of(method));

    assertThatThrownBy(() ->
            service.submit(
                "token",
                method.getId(),
                null,
                new MockMultipartFile(
                    "evidence", "proof.txt", "text/plain", "not an image".getBytes())))
        .isInstanceOf(ResponseStatusException.class);

    verify(storage, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
  }

  @Test
  void retrievesPrivateEvidenceOnlyAfterBusinessMembershipAuthorization() {
    Jwt jwt = jwt();
    PaymentSubmission submission =
        new PaymentSubmission(
            businessId,
            order.getId(),
            UUID.randomUUID(),
            1,
            new BigDecimal("24000"),
            null,
            "private/evidence");
    when(authorization.requireMembership(eq(jwt), eq(businessId), any()))
        .thenReturn(membership(BusinessRole.STAFF));
    when(submissions.findByIdAndBusinessId(submission.getId(), businessId))
        .thenReturn(Optional.of(submission));
    ResponseBytes<GetObjectResponse> stored =
        ResponseBytes.fromByteArray(
            GetObjectResponse.builder().contentType("image/png").build(), PNG);
    when(storage.getObjectAsBytes(any(GetObjectRequest.class))).thenReturn(stored);

    PaymentService.Evidence result = service.evidence(jwt, businessId, submission.getId());

    assertThat(result.contentType()).isEqualTo("image/png");
    assertThat(result.bytes()).containsExactly(PNG);
  }

  @Test
  void savesBusinessPaymentInstructionsForAuthorizedManagers() {
    Jwt jwt = jwt();
    when(authorization.requireMembership(eq(jwt), eq(businessId), any()))
        .thenReturn(membership(BusinessRole.MANAGER));
    when(methods.findAllByBusinessIdOrderByMethodType(businessId)).thenReturn(List.of());
    when(methods.save(any(VendorPaymentMethod.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    PaymentService.PaymentMethodView result =
        service.saveMethod(jwt, businessId, "MTN_MOMO", "Grace Fashion", "677000000", true);

    assertThat(result.type()).isEqualTo("MTN_MOMO");
    assertThat(result.recipientName()).isEqualTo("Grace Fashion");
    assertThat(result.paymentNumber()).isEqualTo("677000000");
    assertThat(result.enabled()).isTrue();
  }

  @Test
  void skipsPaymentSubmissionsWhoseOrderOrMethodIsMissing() {
    Jwt jwt = jwt();
    VendorPaymentMethod method =
        new VendorPaymentMethod(businessId, "MTN_MOMO", "Grace Fashion", "677000000");
    PaymentSubmission orphanedOrder =
        new PaymentSubmission(
            businessId,
            UUID.randomUUID(),
            method.getId(),
            1,
            new BigDecimal("24000"),
            "TX-orphaned-order",
            "private/orphaned-order");
    PaymentSubmission orphanedMethod =
        new PaymentSubmission(
            businessId,
            order.getId(),
            UUID.randomUUID(),
            1,
            new BigDecimal("24000"),
            "TX-orphaned-method",
            "private/orphaned-method");
    PaymentSubmission valid =
        new PaymentSubmission(
            businessId,
            order.getId(),
            method.getId(),
            1,
            new BigDecimal("24000"),
            "TX-valid",
            "private/valid");
    when(authorization.requireMembership(eq(jwt), eq(businessId), any()))
        .thenReturn(membership(BusinessRole.STAFF));
    when(submissions.findAllByBusinessIdOrderBySubmittedAtDesc(businessId))
        .thenReturn(List.of(orphanedOrder, orphanedMethod, valid));
    when(methods.findAllByBusinessIdOrderByMethodType(businessId)).thenReturn(List.of(method));
    when(orders.findAllByIdInAndBusinessId(
            List.of(orphanedOrder.getOrderId(), order.getId()), businessId))
        .thenReturn(List.of(order));

    List<PaymentService.PaymentSubmissionView> result = service.list(jwt, businessId);

    assertThat(result).hasSize(1);
    assertThat(result.get(0).orderReference()).isEqualTo(order.getReference());
    assertThat(result.get(0).transactionReference()).isEqualTo("TX-valid");
  }

  @Test
  void normalizesPaymentMethodTypesIndependentlyOfTheDefaultLocale() {
    Jwt jwt = jwt();
    java.util.Locale previous = java.util.Locale.getDefault();
    try {
      java.util.Locale.setDefault(java.util.Locale.forLanguageTag("tr-TR"));
      when(authorization.requireMembership(eq(jwt), eq(businessId), any()))
          .thenReturn(membership(BusinessRole.MANAGER));
      when(methods.findAllByBusinessIdOrderByMethodType(businessId)).thenReturn(List.of());
      when(methods.save(any(VendorPaymentMethod.class)))
          .thenAnswer(invocation -> invocation.getArgument(0));

      PaymentService.PaymentMethodView result =
          service.saveMethod(jwt, businessId, "mtn_momo", "Grace Fashion", "677000000", true);

      assertThat(result.type()).isEqualTo("MTN_MOMO");
    } finally {
      java.util.Locale.setDefault(previous);
    }
  }

  private BusinessMembership membership(BusinessRole role) {
    return new BusinessMembership(
        businessId, new UserAccount("https://identity.example.test", "vendor"), role);
  }

  private Jwt jwt() {
    return Jwt.withTokenValue("access-token")
        .header("alg", "none")
        .claim("iss", "https://identity.example.test")
        .claim("sub", "vendor")
        .build();
  }
}
