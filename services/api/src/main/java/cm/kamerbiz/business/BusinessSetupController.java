package cm.kamerbiz.business;

import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class BusinessSetupController {
  private final BusinessMembershipAuthorizationService authorization;
  private final JdbcTemplate jdbc;

  public BusinessSetupController(
      BusinessMembershipAuthorizationService authorization, JdbcTemplate jdbc) {
    this.authorization = authorization;
    this.jdbc = jdbc;
  }

  @GetMapping("/api/v1/businesses/{businessId}/setup")
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Setup setup(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID businessId) {
    authorization.requireMembership(jwt, businessId, Set.of(BusinessRole.OWNER));
    return jdbc.queryForObject(
        """
        select
          (nullif(trim(city),'') is not null and
            (nullif(trim(phone),'') is not null or nullif(trim(whatsapp),'') is not null)) profile_ready,
          exists(select 1 from product where business_id=b.id and not archived and not moderated
            and stock_quantity>0) product_ready,
          exists(select 1 from vendor_payment_method where business_id=b.id and enabled) payment_ready,
          exists(select 1 from customer_order where business_id=b.id and order_status='COMPLETED'
            and payment_status='VERIFIED' and total_amount>refunded_amount) sale_completed
        from business_account b where id=?
        """,
        (rs, n) ->
            new Setup(
                rs.getBoolean("profile_ready"), rs.getBoolean("product_ready"),
                rs.getBoolean("payment_ready"), rs.getBoolean("sale_completed")),
        businessId);
  }

  public record Setup(
      boolean profileReady, boolean productReady, boolean paymentReady, boolean saleCompleted) {}
}
