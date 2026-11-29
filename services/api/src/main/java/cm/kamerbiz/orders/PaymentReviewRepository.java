package cm.kamerbiz.orders;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PaymentReviewRepository extends JpaRepository<PaymentReview, UUID> {
  List<PaymentReview> findAllByPaymentSubmissionIdOrderByReviewedAtAsc(UUID submissionId);
}
