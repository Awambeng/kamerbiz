package cm.kamerbiz.business;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import cm.kamerbiz.identity.UserAccount;
import cm.kamerbiz.identity.UserAccountRepository;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@Transactional
class BusinessPersistenceIntegrationTest {
  private static final String ISSUER = "http://localhost:8081/realms/kamerbiz";

  @Autowired private BusinessService businessService;
  @Autowired private BusinessAccountRepository businessRepository;
  @Autowired private BusinessMembershipRepository membershipRepository;
  @Autowired private UserAccountRepository userRepository;
  @Autowired private BusinessMembershipAuthorizationService authorizationService;
  @Autowired private EntityManager entities;

  @Test
  void persistsBusinessAndOwnerMembership() {
    BusinessService.BusinessResponse created =
        businessService.create(
            token("owner-one"), new BusinessService.CreateBusinessRequest("Grace Fashion"));

    assertThat(businessRepository.findById(created.id())).isPresent();
    UserAccount owner =
        userRepository.findByIdentityIssuerAndIdentitySubject(ISSUER, "owner-one").orElseThrow();
    BusinessMembership membership =
        membershipRepository.findByBusinessIdAndUserId(created.id(), owner.getId()).orElseThrow();

    assertThat(created.slug()).isEqualTo("grace-fashion");
    assertThat(membership.getRole()).isEqualTo(BusinessRole.OWNER);
  }

  @Test
  void preventsOneBusinessOwnerFromAccessingAnotherBusiness() {
    BusinessService.BusinessResponse first =
        businessService.create(
            token("owner-one"), new BusinessService.CreateBusinessRequest("First Shop"));
    BusinessService.BusinessResponse second =
        businessService.create(
            token("owner-two"), new BusinessService.CreateBusinessRequest("Second Shop"));

    assertThatThrownBy(() ->
            authorizationService.requireMembership(
                token("owner-one"), second.id(), Set.of(BusinessRole.OWNER)))
        .isInstanceOf(AccessDeniedException.class);
    assertThat(first.id()).isNotEqualTo(second.id());
  }

  @Test
  void ownerCanPersistStoreConfigurationWithoutExposingAnotherOwnersBusiness() {
    var owner = token("profile-owner");
    var shop =
        businessService.create(owner, new BusinessService.CreateBusinessRequest("First name"));
    businessService.create(
        token("other-profile-owner"), new BusinessService.CreateBusinessRequest("Other shop"));
    businessService.update(
        owner,
        shop.id(),
        new BusinessService.UpdateBusinessRequest(
            "Updated shop",
            "Boutique Épices",
            "Local spices",
            "https://images.example.test/logo.png",
            "677000001",
            "677000002",
            "shop@example.test",
            "Market road",
            "Douala",
            "Littoral",
            "Cameroon",
            new BigDecimal("1500")));
    businessRepository.flush();
    entities.clear();

    var persisted = businessService.get(owner, shop.id());
    assertThat(persisted.name()).isEqualTo("Updated shop");
    assertThat(persisted.slug()).isEqualTo("boutique-epices");
    assertThat(persisted.description()).isEqualTo("Local spices");
    assertThat(persisted.logoUrl()).isEqualTo("https://images.example.test/logo.png");
    assertThat(persisted.phone()).isEqualTo("677000001");
    assertThat(persisted.whatsapp()).isEqualTo("677000002");
    assertThat(persisted.email()).isEqualTo("shop@example.test");
    assertThat(persisted.address()).isEqualTo("Market road");
    assertThat(persisted.city()).isEqualTo("Douala");
    assertThat(persisted.region()).isEqualTo("Littoral");
    assertThat(persisted.country()).isEqualTo("Cameroon");
    assertThat(persisted.deliveryFee()).isEqualByComparingTo("1500");
    assertThat(businessService.listMine(owner))
        .extracting(BusinessService.BusinessResponse::id)
        .containsExactly(shop.id());
  }

  private Jwt token(String subject) {
    Instant now = Instant.now();
    return Jwt.withTokenValue("test-token")
        .header("alg", "none")
        .issuer(ISSUER)
        .subject(subject)
        .issuedAt(now)
        .expiresAt(now.plusSeconds(300))
        .build();
  }
}
