package cm.kamerbiz.orders;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CustomerOrderRepository extends JpaRepository<CustomerOrder, UUID> {
  Optional<CustomerOrder> findByTrackingTokenHash(String trackingTokenHash);

  Optional<CustomerOrder> findByIdAndBusinessId(UUID id, UUID businessId);

  List<CustomerOrder> findAllByBusinessIdOrderByCreatedAtDesc(UUID businessId);

  List<CustomerOrder> findAllByIdInAndBusinessId(List<UUID> ids, UUID businessId);

  @Query(
      value =
          """
          select id from customer_order
          where order_status = 'NEW' and payment_status = 'UNPAID' and reservation_expires_at <= :now
          order by reservation_expires_at
          limit 100
          """,
      nativeQuery = true)
  List<UUID> findExpiredReservationIds(@Param("now") Instant now);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select o from CustomerOrder o where o.id = :id")
  Optional<CustomerOrder> findReservationForUpdate(@Param("id") UUID id);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select o from CustomerOrder o where o.id = :id and o.businessId = :businessId")
  Optional<CustomerOrder> findForUpdate(@Param("id") UUID id, @Param("businessId") UUID businessId);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select o from CustomerOrder o where o.trackingTokenHash = :hash")
  Optional<CustomerOrder> findForUpdateByTrackingTokenHash(@Param("hash") String hash);
}
