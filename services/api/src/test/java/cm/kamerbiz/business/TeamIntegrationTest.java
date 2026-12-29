package cm.kamerbiz.business;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import cm.kamerbiz.identity.IdentityService;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class TeamIntegrationTest {
  @Autowired BusinessService businesses;
  @Autowired TeamController teams;
  @Autowired JdbcTemplate db;
  @Autowired IdentityService identity;
  @Autowired MockMvc http;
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
  void agentAccountsCannotAcceptAValidInvitation() {
    String email = UUID.randomUUID() + "@pilot.test";
    Jwt owner = user("owner-" + email, true), agent = user(email, true);
    UUID shop =
        businesses
            .create(owner, new BusinessService.CreateBusinessRequest("Agent invitation"))
            .id();
    entities.flush();
    var access = new TeamController.Access(BusinessRole.STAFF, false, false);
    var token =
        new TeamController.Token(
            teams
                .invite(owner, shop, new TeamController.Invite(email, access))
                .path()
                .split("#")[1]);
    UUID agentId = identity.synchronize(agent).getId();
    entities.flush();
    db.update(
        "insert into user_platform_role(id,user_id,role) values(gen_random_uuid(),?,'AGENT')",
        agentId);

    assertThatThrownBy(() -> teams.accept(agent, token))
        .isInstanceOfSatisfying(
            ResponseStatusException.class,
            failure -> {
              assertThat(failure.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
              assertThat(failure.getReason()).isEqualTo("AGENT_ACCOUNT");
            });

    db.update("delete from user_platform_role where user_id=? and role='AGENT'", agentId);
    assertThat(teams.accept(agent, token)).isEqualTo(shop);
  }

  @Test
  void agentRefusalReturnsAMachineReadableCode() throws Exception {
    String email = UUID.randomUUID() + "@pilot.test";
    Jwt owner = user("owner-" + email, true), agent = user(email, true);
    UUID shop =
        businesses.create(owner, new BusinessService.CreateBusinessRequest("Agent response")).id();
    entities.flush();
    var access = new TeamController.Access(BusinessRole.STAFF, false, false);
    String token =
        teams.invite(owner, shop, new TeamController.Invite(email, access)).path().split("#")[1];
    UUID agentId = identity.synchronize(agent).getId();
    entities.flush();
    db.update(
        "insert into user_platform_role(id,user_id,role) values(gen_random_uuid(),?,'AGENT')",
        agentId);

    http.perform(
            post("/api/v1/team/accept")
                .with(jwt().jwt(agent))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + token + "\"}"))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.status").value(403))
        .andExpect(jsonPath("$.code").value("AGENT_ACCOUNT"));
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
        .isInstanceOfSatisfying(
            ResponseStatusException.class,
            failure -> {
              assertThat(failure.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
              assertThat(failure.getReason()).isEqualTo("VERIFIED_EMAIL_REQUIRED");
            });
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
