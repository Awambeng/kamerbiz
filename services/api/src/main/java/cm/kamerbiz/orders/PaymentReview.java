package cm.kamerbiz.orders;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "payment_review")
public class PaymentReview {
  @Id private UUID id;

  @Column(name = "business_id", nullable = false)
  private UUID businessId;

  @Column(name = "payment_submission_id", nullable = false)
  private UUID paymentSubmissionId;

  @Column(name = "reviewer_user_id", nullable = false)
  private UUID reviewerUserId;

  @Column(nullable = false, length = 16)
  private String decision;

  @Column(length = 500)
  private String note;

  @Column(name = "reviewed_at", nullable = false)
  private Instant reviewedAt;

  protected PaymentReview() {}

  public PaymentReview(
      UUID businessId, UUID submissionId, UUID reviewerId, String decision, String note) {
    this.id = UUID.randomUUID();
    this.businessId = businessId;
    this.paymentSubmissionId = submissionId;
    this.reviewerUserId = reviewerId;
    this.decision = decision;
    this.note = note;
    this.reviewedAt = Instant.now();
  }
}
