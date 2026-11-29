package cm.kamerbiz.orders;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PaymentSubmissionRepository extends JpaRepository<PaymentSubmission, UUID> {
  List<PaymentSubmission> findAllByOrderIdOrderByAttemptNumberDesc(UUID orderId);

  List<PaymentSubmission> findAllByBusinessIdOrderBySubmittedAtDesc(UUID businessId);

  Optional<PaymentSubmission> findByIdAndBusinessId(UUID id, UUID businessId);

  @Query(
      "select coalesce(max(p.attemptNumber), 0) from PaymentSubmission p where p.orderId = :orderId")
  int findLastAttempt(@Param("orderId") UUID orderId);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select p from PaymentSubmission p where p.id = :id and p.businessId = :businessId")
  Optional<PaymentSubmission> findForUpdate(
      @Param("id") UUID id, @Param("businessId") UUID businessId);
}
