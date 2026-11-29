package cm.kamerbiz.orders;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VendorPaymentMethodRepository extends JpaRepository<VendorPaymentMethod, UUID> {
  List<VendorPaymentMethod> findAllByBusinessIdOrderByMethodType(UUID businessId);

  List<VendorPaymentMethod> findAllByBusinessIdAndEnabledTrueOrderByMethodType(UUID businessId);

  Optional<VendorPaymentMethod> findByIdAndBusinessId(UUID id, UUID businessId);
}
