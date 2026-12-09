package cm.kamerbiz.business;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BusinessAccountRepository extends JpaRepository<BusinessAccount, UUID> {
  Optional<BusinessAccount> findBySlug(String slug);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select b from BusinessAccount b where b.slug = :slug")
  Optional<BusinessAccount> findForCheckout(@Param("slug") String slug);

  boolean existsBySlug(String slug);
}
