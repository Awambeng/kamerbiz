package cm.kamerbiz.verification;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import cm.kamerbiz.agents.AgentNetworkService;
import cm.kamerbiz.business.*;
import cm.kamerbiz.catalog.*;
import cm.kamerbiz.identity.*;
import java.awt.image.BufferedImage;
import java.io.*;
import java.math.BigDecimal;
import java.util.*;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest(
    properties = {
      "app.verification.mode=LIVE",
      "app.verification.encryption-key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
      "app.verification.notice-version=synthetic-notice-v1",
      "app.verification.privacy-contact=privacy@example.invalid",
      "app.verification.require-approved-for-promotion=true"
    })
@AutoConfigureMockMvc
@Transactional
class VerificationIntegrationTest {
  @Autowired VerificationService verification;
  @Autowired IdentityService identities;
  @Autowired BusinessService businesses;
  @Autowired BusinessMembershipAuthorizationService authorization;
  @Autowired AgentNetworkService agents;
  @Autowired ProductRepository products;
  @Autowired JdbcTemplate db;
  @Autowired MockMvc http;
  Jwt owner = identity(), reviewer = identity(), other = identity(), agent = identity();
  UUID ownerId, reviewerId;
  BusinessService.BusinessResponse shop;
  MockMultipartFile image;

  static Jwt identity() {
    return Jwt.withTokenValue("synthetic")
        .header("alg", "none")
        .issuer("http://identity.test")
        .subject(UUID.randomUUID().toString())
        .build();
  }

  @BeforeEach
  void setup() throws Exception {
    shop =
        businesses.create(
            owner, new BusinessService.CreateBusinessRequest("Verification " + UUID.randomUUID()));
    ownerId = identities.synchronize(owner).getId();
    reviewerId = identities.synchronize(reviewer).getId();
    identities.synchronize(other);
    db.update(
        "insert into user_platform_role values(gen_random_uuid(),?,'PLATFORM_ADMIN'),(gen_random_uuid(),?,'IDENTITY_REVIEWER')",
        reviewerId,
        reviewerId);
    db.update(
        "update business_account set phone='600000005',address='Fictional Street',city='Douala' where id=?",
        shop.id());
    var picture = new BufferedImage(600, 300, BufferedImage.TYPE_INT_RGB);
    var graphics = picture.createGraphics();
    graphics.drawString("FICTIONAL TEST DOCUMENT", 20, 100);
    graphics.dispose();
    var out = new ByteArrayOutputStream();
    ImageIO.write(picture, "png", out);
    image = new MockMultipartFile("front", "synthetic.png", "image/png", out.toByteArray());
  }

  VerificationService.State submit(int revision) {
    return verification.submit(
        owner,
        shop.id(),
        "Synthetic Owner",
        revision,
        "synthetic-notice-v1",
        true,
        true,
        image,
        image,
        image);
  }

  void approve(int revision) {
    for (String kind : List.of("ID_FRONT", "ID_BACK", "SHOP_PROOF"))
      verification.document(reviewer, shop.id(), kind, true);
    verification.decide(
        reviewer, shop.id(), revision, "VERIFIED", "Synthetic evidence reviewed", true, true);
  }

  void code(Runnable action, int status) {
    assertThatThrownBy(action::run)
        .isInstanceOfSatisfying(
            ResponseStatusException.class,
            e -> assertThat(e.getStatusCode().value()).isEqualTo(status));
  }

  @Test
  void submissionEncryptsEvidenceAndDoesNotVerifyUntilReviewed() {
    var state = submit(0);
    assertThat(state.application().get("status")).isEqualTo("PENDING");
    assertThat(verification.verified(shop.id())).isFalse();
    byte[] saved =
        db.queryForObject(
            "select encrypted_bytes from verification_document where business_id=? and kind='ID_FRONT'",
            byte[].class,
            shop.id());
    assertThat(java.util.Arrays.copyOf(saved, 4)).isNotEqualTo(new byte[] {(byte) 137, 80, 78, 71});
    assertThat(verification.document(owner, shop.id(), "ID_FRONT", false).getBody())
        .startsWith(new byte[] {(byte) 137, 80, 78, 71});
    assertThat(verification.history(owner, shop.id(), false, 0))
        .extracting(row -> row.get("action"))
        .contains("SUBMITTED", "DOCUMENT_VIEWED");
  }

  @Test
  void approvalPublishesOnlyBadgeAndNotIdentityEvidence() throws Exception {
    submit(0);
    approve(1);
    http.perform(get("/api/v1/public/stores/" + shop.slug() + "/verification"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.verified").value(true))
        .andExpect(jsonPath("$.legalName").doesNotExist())
        .andExpect(jsonPath("$.ownerId").doesNotExist())
        .andExpect(jsonPath("$.documents").doesNotExist());
    http.perform(get("/api/v1/businesses/" + shop.id() + "/verification/documents/ID_FRONT"))
        .andExpect(status().isUnauthorized());
    http.perform(
            get("/api/v1/businesses/" + shop.id() + "/verification/documents/ID_FRONT")
                .with(jwt().jwt(owner)))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(content().contentType("image/png"));
  }

  @Test
  void ownershipAndDedicatedReviewerGrantAreBothEnforced() {
    submit(0);
    assertThatThrownBy(() -> verification.own(other, shop.id()))
        .isInstanceOf(AccessDeniedException.class);
    assertThatThrownBy(() -> verification.document(other, shop.id(), "ID_FRONT", false))
        .isInstanceOf(AccessDeniedException.class);
    assertThatThrownBy(() -> verification.queue(owner, "PENDING", 0))
        .isInstanceOf(AccessDeniedException.class);
    db.update(
        "delete from user_platform_role where user_id=? and role='IDENTITY_REVIEWER'", reviewerId);
    assertThatThrownBy(() -> verification.document(reviewer, shop.id(), "ID_FRONT", true))
        .isInstanceOf(AccessDeniedException.class);
  }

  @Test
  void managersAndStaffCannotSubmitOrReadPrivateEvidence() {
    var user = identities.synchronize(other);
    for (String role : List.of("MANAGER", "STAFF")) {
      db.update(
          "insert into business_membership(id,business_id,user_id,role,created_at) values(gen_random_uuid(),?,?,?,now()) on conflict(business_id,user_id) do update set role=excluded.role",
          shop.id(),
          user.getId(),
          role);
      assertThatThrownBy(() -> verification.own(other, shop.id()))
          .isInstanceOf(AccessDeniedException.class);
      assertThatThrownBy(() ->
              verification.submit(
                  other,
                  shop.id(),
                  "Someone",
                  0,
                  "synthetic-notice-v1",
                  true,
                  true,
                  image,
                  image,
                  image))
          .isInstanceOf(AccessDeniedException.class);
    }
  }

  @Test
  void reviewerCannotApproveTheirOwnShop() {
    submit(0);
    db.update(
        "insert into business_membership(id,business_id,user_id,role,created_at) values(gen_random_uuid(),?,?,'MANAGER',now())",
        shop.id(),
        reviewerId);
    assertThatThrownBy(() -> approve(1)).isInstanceOf(AccessDeniedException.class);
  }

  @Test
  void staleSubmissionsDecisionsAndDuplicatePendingRequestsDoNotOverwrite() {
    submit(0);
    code(() -> submit(0), 409);
    code(() -> submit(1), 409);
    code(() -> approve(0), 409);
    approve(1);
    code(() -> approve(1), 409);
    assertThat(verification.own(owner, shop.id()).application().get("revision")).isEqualTo(2);
  }

  @Test
  void rejectionAllowsCorrectionAndResubmissionAndRevocationHidesBadge() {
    submit(0);
    verification.decide(
        reviewer, shop.id(), 1, "CHANGES_REQUESTED", "Use a readable shop document", false, false);
    assertThat(submit(2).application().get("status")).isEqualTo("PENDING");
    approve(3);
    assertThat(verification.verified(shop.id())).isTrue();
    verification.decide(
        reviewer,
        shop.id(),
        4,
        "REVOKED",
        "Connection to shop no longer established",
        false,
        false);
    assertThat(verification.verified(shop.id())).isFalse();
  }

  @Test
  void noticeConsentProfileAndAllDocumentsAreRequired() {
    code(
        () ->
            verification.submit(
                owner, shop.id(), "Synthetic", 0, "outdated", true, true, image, image, image),
        400);
    code(
        () ->
            verification.submit(
                owner,
                shop.id(),
                "Synthetic",
                0,
                "synthetic-notice-v1",
                false,
                true,
                image,
                image,
                image),
        400);
    code(
        () ->
            verification.submit(
                owner,
                shop.id(),
                "Synthetic",
                0,
                "synthetic-notice-v1",
                true,
                true,
                image,
                null,
                image),
        400);
    db.update("update business_account set address=null where id=?", shop.id());
    code(() -> submit(0), 422);
    assertThat(verification.own(owner, shop.id()).application()).isNull();
  }

  @Test
  void corruptOversizedAndMismatchedImagesAreRejectedWithoutPartialSubmission() {
    for (var invalid :
        List.of(
            new MockMultipartFile("front", "x.svg", "image/svg+xml", "<svg/>".getBytes()),
            new MockMultipartFile("front", "x.jpg", "image/jpeg", new byte[5242881])))
      code(
          () ->
              verification.submit(
                  owner,
                  shop.id(),
                  "Synthetic",
                  0,
                  "synthetic-notice-v1",
                  true,
                  true,
                  invalid,
                  image,
                  image),
          400);
    assertThat(
            db.queryForObject(
                "select count(*) from verification_document where business_id=?",
                Integer.class,
                shop.id()))
        .isZero();
  }

  @Test
  void approvalRequiresReviewAttestationsAndNonexpiredEvidence() {
    submit(0);
    code(
        () -> verification.decide(reviewer, shop.id(), 1, "VERIFIED", "Reviewed", false, true),
        409);
    db.update(
        "update shop_verification set delete_after=now()-interval '1 second' where business_id=?",
        shop.id());
    code(
        () -> verification.decide(reviewer, shop.id(), 1, "VERIFIED", "Reviewed", true, true), 409);
  }

  @Test
  void identityDetailChangeInvalidatesPendingOrVerifiedApplication() {
    submit(0);
    approve(1);
    db.update("update business_account set city='Yaounde' where id=?", shop.id());
    assertThat(verification.verified(shop.id())).isFalse();
    assertThat(verification.own(owner, shop.id()).application().get("status"))
        .isEqualTo("CHANGES_REQUESTED");
    assertThat(verification.history(owner, shop.id(), false, 0))
        .extracting(row -> row.get("action"))
        .contains("SHOP_DETAILS_CHANGED");
  }

  @Test
  void expiryDeletesEvidenceButPreservesDecisionsAndAudit() {
    submit(0);
    approve(1);
    db.update(
        "update shop_verification set delete_after=now()-interval '1 second' where business_id=?",
        shop.id());
    code(() -> verification.document(owner, shop.id(), "ID_FRONT", false), 404);
    verification.purgeExpired();
    verification.purgeExpired();
    assertThat(
            db.queryForObject(
                "select count(*) from verification_document where business_id=?",
                Integer.class,
                shop.id()))
        .isZero();
    assertThat(verification.verified(shop.id())).isTrue();
    assertThat(verification.history(owner, shop.id(), false, 0))
        .extracting(row -> row.get("action"))
        .containsOnlyOnce("EVIDENCE_DELETED");
  }

  @Test
  void expiredPendingApplicationNeedsFreshSubmission() {
    submit(0);
    db.update(
        "update shop_verification set delete_after=now()-interval '1 second' where business_id=?",
        shop.id());
    verification.purgeExpired();
    assertThat(verification.own(owner, shop.id()).application().get("status"))
        .isEqualTo("CHANGES_REQUESTED");
    code(
        () -> verification.decide(reviewer, shop.id(), 2, "VERIFIED", "Reviewed", true, true), 409);
    submit(2);
  }

  @Test
  void withdrawalDeletesEvidenceRemovesBadgeAndPreservesAudit() {
    submit(0);
    approve(1);
    verification.withdraw(owner, shop.id(), 2);
    assertThat(verification.verified(shop.id())).isFalse();
    assertThat(verification.own(owner, shop.id()).application().get("legalName"))
        .isEqualTo("[removed]");
    code(() -> verification.document(owner, shop.id(), "ID_FRONT", false), 404);
  }

  @Test
  void testModeCanNeverIssuePublicTrustBadge() {
    var testEvidence =
        new VerificationEvidence(
            "TEST", "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=", "test", 30, "", false);
    var testService = new VerificationService(db, identities, authorization, testEvidence);
    code(
        () ->
            testService.submit(
                owner, shop.id(), "Synthetic", 0, "test", true, false, image, image, image),
        400);
    testService.submit(owner, shop.id(), "Synthetic", 0, "test", true, true, image, image, image);
    approve(1);
    assertThat(verification.verified(shop.id())).isFalse();
  }

  @Test
  void gatedMarketplaceRejectsUnverifiedAndRevokedSellersIncludingExistingLinks() {
    agents.enroll(agent, new AgentNetworkService.ProfileUpdate("600000001", "Synthetic recipient"));
    var p =
        products.saveAndFlush(
            new Product(
                shop.id(),
                "VERIFY",
                "Verified product",
                null,
                "Goods",
                new BigDecimal("100"),
                3,
                null));
    agents.configure(
        owner,
        shop.id(),
        p.getId(),
        new AgentNetworkService.Terms(true, "FIXED", BigDecimal.TEN, null));
    assertThat(agents.offers(agent, "Verified product", "", 0)).isEmpty();
    code(() -> agents.link(agent, p.getId()), 404);
    submit(0);
    approve(1);
    String url = agents.link(agent, p.getId()).url();
    assertThat(agents.offers(agent, "Verified product", "", 0)).hasSize(1);
    verification.decide(reviewer, shop.id(), 2, "REVOKED", "Review revoked", false, false);
    code(() -> agents.visit(url.substring(url.lastIndexOf('/') + 1), null), 404);
  }

  @Test
  void suspendedOwnerAndMembershipLossHidePublicVerification() {
    submit(0);
    approve(1);
    db.update("update user_account set status='SUSPENDED' where id=?", ownerId);
    assertThat(verification.verified(shop.id())).isFalse();
    db.update("update user_account set status='ACTIVE' where id=?", ownerId);
    db.update(
        "delete from business_membership where business_id=? and user_id=?", shop.id(), ownerId);
    assertThat(verification.verified(shop.id())).isFalse();
  }

  @Test
  void accountDeletionPurgesIdentityAndRevokesVerification() {
    submit(0);
    approve(1);
    db.update("update user_account set status='DELETION_REQUESTED' where id=?", ownerId);
    verification.purgeExpired();
    assertThat(
            db.queryForObject(
                "select legal_name from shop_verification where business_id=?",
                String.class,
                shop.id()))
        .isEqualTo("[removed]");
    assertThat(
            db.queryForObject(
                "select status from shop_verification where business_id=?",
                String.class,
                shop.id()))
        .isEqualTo("REVOKED");
    assertThat(
            db.queryForObject(
                "select count(*) from verification_document where business_id=?",
                Integer.class,
                shop.id()))
        .isZero();
  }

  @Test
  void approvalNeedsCurrentReviewerViewsAndRetentionCannotBeExtendedByConfigChange() {
    submit(0);
    code(
        () -> verification.decide(reviewer, shop.id(), 1, "VERIFIED", "Reviewed", true, true), 409);
    for (String kind : List.of("ID_FRONT", "ID_BACK", "SHOP_PROOF"))
      verification.document(reviewer, shop.id(), kind, true);
    var changedPolicy =
        new VerificationService(
            db,
            identities,
            authorization,
            new VerificationEvidence(
                "LIVE",
                "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
                "next-policy",
                90,
                "privacy@example.invalid",
                true));
    changedPolicy.decide(
        reviewer, shop.id(), 1, "VERIFIED", "Reviewed under original policy", true, true);
    assertThat(
            db.queryForObject(
                "select round(extract(epoch from(delete_after-reviewed_at))/86400)::integer from shop_verification where business_id=?",
                Integer.class,
                shop.id()))
        .isEqualTo(30);
  }

  @Test
  void encryptedEvidenceTamperingCannotReturnPlaintext() {
    submit(0);
    byte[] saved =
        db.queryForObject(
            "select encrypted_bytes from verification_document where business_id=? and kind='ID_FRONT'",
            byte[].class,
            shop.id());
    saved[saved.length - 1] ^= 1;
    db.update(
        "update verification_document set encrypted_bytes=? where business_id=? and kind='ID_FRONT'",
        saved,
        shop.id());
    code(() -> verification.document(owner, shop.id(), "ID_FRONT", false), 503);
  }
}
