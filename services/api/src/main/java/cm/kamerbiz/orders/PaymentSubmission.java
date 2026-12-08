package cm.kamerbiz.orders;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "payment_submission")
public class PaymentSubmission {
  @Id private UUID id;

  @Column(name = "business_id", nullable = false)
  private UUID businessId;

  @Column(name = "order_id", nullable = false)
  private UUID orderId;

  @Column(name = "payment_method_id", nullable = false)
  private UUID paymentMethodId;

  @Column(name = "attempt_number", nullable = false)
  private int attemptNumber;

  @Column(nullable = false, precision = 18, scale = 2)
  private BigDecimal amount;

  @Column(name = "transaction_reference", length = 120)
  private String transactionReference;

  @Column(name = "evidence_object_key", length = 500)
  private String evidenceObjectKey;

  @Column(name = "evidence_sha256", length = 64)
  private String evidenceSha256;

  @Column(nullable = false, length = 24)
  private String status;

  @Column(name = "rejection_reason", length = 500)
  private String rejectionReason;

  @Column(name = "submitted_at", nullable = false)
  private Instant submittedAt;

  @Column(name = "reviewed_at")
  private Instant reviewedAt;

  @Column(name = "reviewed_by")
  private UUID reviewedBy;

  protected PaymentSubmission() {}

  public PaymentSubmission(
      UUID businessId,
      UUID orderId,
      UUID paymentMethodId,
      int attemptNumber,
      BigDecimal amount,
      String transactionReference,
      String evidenceObjectKey) {
    this.id = UUID.randomUUID();
    this.businessId = businessId;
    this.orderId = orderId;
    this.paymentMethodId = paymentMethodId;
    this.attemptNumber = attemptNumber;
    this.amount = amount;
    this.transactionReference = transactionReference;
    this.evidenceObjectKey = evidenceObjectKey;
    this.status = "SUBMITTED";
    this.submittedAt = Instant.now();
  }

  void recordEvidenceDigest(String digest) {
    this.evidenceSha256 = digest;
  }

  public void review(String decision, String reason, UUID reviewerId) {
    this.status = decision;
    this.rejectionReason = reason;
    this.reviewedBy = reviewerId;
    this.reviewedAt = Instant.now();
  }

  public UUID getId() {
    return id;
  }

  public UUID getBusinessId() {
    return businessId;
  }

  public UUID getOrderId() {
    return orderId;
  }

  public UUID getPaymentMethodId() {
    return paymentMethodId;
  }

  public int getAttemptNumber() {
    return attemptNumber;
  }

  public BigDecimal getAmount() {
    return amount;
  }

  public String getTransactionReference() {
    return transactionReference;
  }

  public String getEvidenceObjectKey() {
    return evidenceObjectKey;
  }

  public String getStatus() {
    return status;
  }

  public String getRejectionReason() {
    return rejectionReason;
  }

  public Instant getSubmittedAt() {
    return submittedAt;
  }

  public Instant getReviewedAt() {
    return reviewedAt;
  }

  public UUID getReviewedBy() {
    return reviewedBy;
  }
}
