package cm.kamerbiz.catalog;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductRepository extends JpaRepository<Product, UUID> {
  List<Product> findAllByBusinessIdAndArchivedOrderByUpdatedAtDesc(
      UUID businessId, boolean archived);

  @Query(
      "select p from Product p where p.businessId = :businessId and p.archived = false and p.moderated = false and p.stockQuantity > :stockQuantity order by p.updatedAt desc")
  List<Product> findAllByBusinessIdAndArchivedFalseAndStockQuantityGreaterThanOrderByUpdatedAtDesc(
      UUID businessId, int stockQuantity);

  List<Product> findAllByBusinessIdOrderByUpdatedAtDesc(UUID businessId);

  Optional<Product> findByIdAndBusinessId(UUID id, UUID businessId);

  boolean existsByBusinessIdAndProductCode(UUID businessId, String productCode);

  @Query(
      "select count(p)>0 from Product p left join p.additionalImages photo where p.businessId=:businessId and (p.imageUrl=:imageUrl or photo=:imageUrl)")
  boolean existsByBusinessIdAndImageUrl(UUID businessId, String imageUrl);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select p from Product p where p.id = :id and p.businessId = :businessId")
  Optional<Product> findForUpdate(@Param("id") UUID id, @Param("businessId") UUID businessId);
}
