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
  // A retry for the same opaque key waits for the first checkout's transaction to commit.
  @Query(
      value = "select 1 from pg_advisory_xact_lock(hashtextextended(:tokenHash, 0))",
      nativeQuery = true)
  int serializeCheckoutKey(@Param("tokenHash") String tokenHash);

  Optional<CustomerOrder> findByPublicStatusKey(UUID publicStatusKey);

  Optional<CustomerOrder> findByTrackingTokenHash(String trackingTokenHash);

  Optional<CustomerOrder> findByIdAndBusinessId(UUID id, UUID businessId);

  List<CustomerOrder> findAllByBusinessIdOrderByCreatedAtDesc(UUID businessId);

  @Query(
      """
      select o from CustomerOrder o
      where o.businessId = :businessId
        and not (o.orderStatus = 'NEW' and o.paymentStatus = 'UNPAID'
          and o.reservationExpiresAt is not null)
        and (:status = '' or o.orderStatus = :status or o.fulfilmentStatus = :status)
        and (:search = '' or locate(:search, lower(o.reference)) > 0
          or locate(:search, lower(o.customerName)) > 0 or locate(:search, o.phone) > 0)
      order by o.createdAt desc, o.id asc
      """)
  org.springframework.data.domain.Slice<CustomerOrder> findVendorQueue(
      UUID businessId,
      String search,
      String status,
      org.springframework.data.domain.Pageable pageable);

  List<CustomerOrder> findAllByIdInAndBusinessId(List<UUID> ids, UUID businessId);

  // Live holds of one phone number, so a repeat order from the same buyer is visible.
  @Query(
      value =
          """
          select count(*) from customer_order
          where business_id = :businessId and order_status = 'NEW'
            and payment_status in ('UNPAID', 'REJECTED')
            and reservation_expires_at > :now
            and crm_phone(phone) is not distinct from crm_phone(:phone)
          """,
      nativeQuery = true)
  long countOpenHolds(
      @Param("businessId") UUID businessId,
      @Param("phone") String phone,
      @Param("now") Instant now);

  @Query(
      value =
          """
          select id from customer_order
          where order_status = 'NEW' and payment_status in ('UNPAID', 'REJECTED') and reservation_expires_at <= :now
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
