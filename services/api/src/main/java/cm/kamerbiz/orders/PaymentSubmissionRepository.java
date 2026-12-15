package cm.kamerbiz.orders;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PaymentSubmissionRepository extends JpaRepository<PaymentSubmission, UUID> {
  List<PaymentSubmission> findAllByOrderIdOrderByAttemptNumberDesc(UUID orderId);

  List<PaymentSubmission> findAllByBusinessIdOrderBySubmittedAtDesc(UUID businessId);

  @Query(
      """
      select p from PaymentSubmission p join CustomerOrder o on o.id = p.orderId and o.businessId = p.businessId
      where p.businessId = :businessId
        and (:status = '' or p.status = :status)
        and (:search = '' or locate(:search, lower(o.reference)) > 0
          or locate(:search, lower(p.transactionReference)) > 0)
      order by p.submittedAt desc, p.id asc
      """)
  org.springframework.data.domain.Slice<PaymentSubmission> findVendorQueue(
      UUID businessId,
      String search,
      String status,
      org.springframework.data.domain.Pageable pageable);

  org.springframework.data.domain.Slice<PaymentSubmission>
      findAllByBusinessIdAndOrderIdOrderByAttemptNumberDesc(
          UUID businessId, UUID orderId, org.springframework.data.domain.Pageable pageable);

  @Query(
      value =
          """
          select p.id from payment_submission p
          where p.business_id = :businessId and p.id in (:ids) and exists (
              select 1 from payment_submission other
              where other.business_id = p.business_id and other.order_id <> p.order_id and
                ((p.evidence_sha256 is not null and other.evidence_sha256 = p.evidence_sha256) or
                 (p.transaction_reference is not null and other.payment_method_id = p.payment_method_id
                  and lower(other.transaction_reference) = lower(p.transaction_reference))))
          """,
      nativeQuery = true)
  Set<UUID> findDuplicateEvidenceIds(
      @Param("businessId") UUID businessId, @Param("ids") List<UUID> ids);

  Optional<PaymentSubmission> findByIdAndBusinessId(UUID id, UUID businessId);

  @Query(
      "select coalesce(max(p.attemptNumber), 0) from PaymentSubmission p where p.orderId = :orderId")
  int findLastAttempt(@Param("orderId") UUID orderId);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select p from PaymentSubmission p where p.id = :id and p.businessId = :businessId")
  Optional<PaymentSubmission> findForUpdate(
      @Param("id") UUID id, @Param("businessId") UUID businessId);
}
