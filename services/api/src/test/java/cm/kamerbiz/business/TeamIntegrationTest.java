package cm.kamerbiz.business;

import static org.assertj.core.api.Assertions.*;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
@Transactional
class TeamIntegrationTest {
  @Autowired BusinessService businesses;
  @Autowired TeamController teams;
  @Autowired JdbcTemplate db;
  @Autowired jakarta.persistence.EntityManager entities;

  Jwt user(String email, boolean verified) {
    return Jwt.withTokenValue("synthetic")
        .header("alg", "none")
        .issuer("https://pilot.test/identity")
        .subject(email)
        .claim("email", email)
        .claim("email_verified", verified)
        .build();
  }

  @Test
  void replacementExpiryAndRevocationInvalidateLinksAndPreventOwnerChanges() {
    String email = UUID.randomUUID() + "@pilot.test";
    Jwt owner = user("owner-" + email, true), staff = user(email, true);
    UUID shop =
        businesses
            .create(owner, new BusinessService.CreateBusinessRequest("Invite lifecycle"))
            .id();
    entities.flush();
    var access = new TeamController.Access(BusinessRole.STAFF, false, false);
    var request = new TeamController.Invite(email, access);
    var old = new TeamController.Token(teams.invite(owner, shop, request).path().split("#")[1]);
    var next = new TeamController.Token(teams.invite(owner, shop, request).path().split("#")[1]);
    assertThatThrownBy(() -> teams.accept(staff, old)).isInstanceOf(ResponseStatusException.class);
    UUID invitation = teams.team(owner, shop).pending().getFirst().id();
    teams.revoke(owner, shop, invitation);
    assertThatThrownBy(() -> teams.accept(staff, next)).isInstanceOf(ResponseStatusException.class);
    var expired = new TeamController.Token(teams.invite(owner, shop, request).path().split("#")[1]);
    db.update(
        "update team_invitation set expires_at=now()-interval '1 day' where business_id=?", shop);
    assertThat(teams.team(owner, shop).pending()).isEmpty();
    assertThatThrownBy(() -> teams.accept(staff, expired))
        .isInstanceOf(ResponseStatusException.class);
    UUID ownerMembership = teams.team(owner, shop).members().getFirst().id();
    assertThatThrownBy(() -> teams.remove(owner, shop, ownerMembership))
        .isInstanceOf(ResponseStatusException.class);
    assertThatThrownBy(() -> teams.update(owner, shop, ownerMembership, access))
        .isInstanceOf(ResponseStatusException.class);
    assertThatThrownBy(() ->
            teams.invite(
                owner,
                shop,
                new TeamController.Invite(
                    email, new TeamController.Access(BusinessRole.STAFF, true, false))))
        .isInstanceOf(ResponseStatusException.class);
  }

  @Test
  void verifiedInviteJoinsOneShopAndRevocationTakesImmediateEffect() {
    String email = UUID.randomUUID() + "@pilot.test";
    Jwt owner = user("owner-" + email, true), manager = user(email, true);
    UUID shop =
        businesses.create(owner, new BusinessService.CreateBusinessRequest("Team test")).id();
    entities.flush();
    var role = new TeamController.Access(BusinessRole.MANAGER, false, false);
    var invite = new TeamController.Invite(email, role);
    var token = new TeamController.Token(teams.invite(owner, shop, invite).path().split("#")[1]);
    assertThatThrownBy(() -> teams.accept(user(email, false), token))
        .isInstanceOf(AccessDeniedException.class);
    assertThatThrownBy(() -> teams.accept(owner, token))
        .isInstanceOf(ResponseStatusException.class);
    assertThat(teams.accept(manager, token)).isEqualTo(shop);
    assertThatThrownBy(() -> teams.accept(manager, token))
        .isInstanceOf(ResponseStatusException.class);
    assertThat(businesses.get(manager, shop).canExport()).isFalse();
    assertThatThrownBy(() -> teams.team(manager, shop)).isInstanceOf(AccessDeniedException.class);
    var member =
        teams.team(owner, shop).members().stream()
            .filter(m -> m.role().equals("MANAGER"))
            .findFirst()
            .orElseThrow();
    teams.update(
        owner, shop, member.id(), new TeamController.Access(BusinessRole.MANAGER, true, true));
    entities.clear();
    assertThat(businesses.get(manager, shop).canRefund()).isTrue();
    assertThat(businesses.get(manager, shop).canExport()).isTrue();
    teams.remove(owner, shop, member.id());
    assertThatThrownBy(() -> businesses.get(manager, shop))
        .isInstanceOf(AccessDeniedException.class);
    assertThat(
            db.queryForObject(
                "select count(*) from team_access_event where business_id=?", Integer.class, shop))
        .isEqualTo(4);
  }
}
