package cm.kamerbiz.verification;

import cm.kamerbiz.business.*;
import cm.kamerbiz.identity.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class VerificationService {
  private final JdbcTemplate db;
  private final IdentityService identities;
  private final BusinessMembershipAuthorizationService authorization;
  private final VerificationEvidence evidence;

  public VerificationService(
      JdbcTemplate db,
      IdentityService identities,
      BusinessMembershipAuthorizationService authorization,
      VerificationEvidence evidence) {
    this.db = db;
    this.identities = identities;
    this.authorization = authorization;
    this.evidence = evidence;
  }

  public record State(
      String mode,
      String noticeVersion,
      int retentionDays,
      String privacyContact,
      boolean promotionRequired,
      Map<String, Object> application) {}

  public State own(Jwt jwt, UUID business) {
    owner(jwt, business);
    return new State(
        evidence.mode,
        evidence.notice,
        evidence.retentionDays,
        evidence.privacyContact,
        evidence.promotionRequired,
        state(business));
  }

  private UUID owner(Jwt jwt, UUID business) {
    return authorization
        .requireMembership(jwt, business, Set.of(BusinessRole.OWNER))
        .getUser()
        .getId();
  }

  private UUID reviewer(Jwt jwt) {
    var user = identities.synchronize(jwt);
    boolean grant =
        Boolean.TRUE.equals(
            db.queryForObject(
                "select exists(select 1 from user_platform_role where user_id=? and role='IDENTITY_REVIEWER')",
                Boolean.class,
                user.getId()));
    if (!identities.isPlatformAdmin(user) || !grant)
      throw new AccessDeniedException("Verification review access required.");
    return user.getId();
  }

  private static final String FIELDS =
      "business_id as \"businessId\",owner_id as \"ownerId\",legal_name as \"legalName\",status,revision,test_only as \"testOnly\",submitted_at as \"submittedAt\",reviewed_at as \"reviewedAt\",reason,delete_after as \"deleteAfter\",evidence_deleted_at as \"evidenceDeletedAt\",retention_days as \"retentionDays\"";

  private Map<String, Object> state(UUID business) {
    return db
        .queryForList("select " + FIELDS + " from shop_verification where business_id=?", business)
        .stream()
        .findFirst()
        .orElse(null);
  }

  private void lock(UUID business, int expected) {
    // Same lock order as shop updates; profile invalidation cannot race a submission or approval.
    db.queryForObject(
        "select id from business_account where id=? for update", UUID.class, business);
    var versions =
        db.queryForList(
            "select revision from shop_verification where business_id=? for update",
            Integer.class,
            business);
    if ((versions.isEmpty() ? 0 : versions.getFirst()) != expected)
      throw error(409, "Verification changed. Refresh before saving.");
  }

  public State submit(
      Jwt jwt,
      UUID business,
      String legalName,
      int revision,
      String noticeVersion,
      boolean consent,
      boolean fictional,
      MultipartFile front,
      MultipartFile back,
      MultipartFile proof) {
    UUID actor = owner(jwt, business);
    if (evidence.mode.equals("DISABLED"))
      throw error(503, "Verification submissions are not enabled.");
    if (!consent
        || !evidence.notice.equals(noticeVersion)
        || (evidence.mode.equals("TEST") && !fictional))
      throw error(400, "Confirm the current notice before submitting.");
    if (legalName == null || legalName.isBlank() || legalName.length() > 150 || revision < 0)
      throw error(400, "Enter the owner's legal name.");
    lock(business, revision);
    var prior = state(business);
    if (prior != null && "PENDING".equals(prior.get("status")))
      throw error(409, "Wait for the pending review.");
    var profile =
        db.queryForMap("select phone,address,city from business_account where id=?", business);
    if (java.util.stream.Stream.of("phone", "address", "city")
        .anyMatch(k -> profile.get(k) == null || profile.get(k).toString().isBlank()))
      throw error(422, "Save the shop phone, address and city before verification.");
    Map<String, byte[]> encrypted = new LinkedHashMap<>();
    encrypted.put("ID_FRONT", evidence.prepare(front, business + ":ID_FRONT"));
    encrypted.put("ID_BACK", evidence.prepare(back, business + ":ID_BACK"));
    encrypted.put("SHOP_PROOF", evidence.prepare(proof, business + ":SHOP_PROOF"));
    db.update(
        """
        insert into shop_verification(business_id,owner_id,legal_name,status,notice_version,test_only,delete_after,retention_days)
        values(?,?,?,'PENDING',?,?,now()+make_interval(days=>?),?)
        on conflict(business_id) do update set owner_id=excluded.owner_id,legal_name=excluded.legal_name,
          status='PENDING',revision=shop_verification.revision+1,notice_version=excluded.notice_version,
          test_only=excluded.test_only,submitted_at=now(),reviewed_at=null,reviewer_id=null,reason='',
          delete_after=excluded.delete_after,retention_days=excluded.retention_days,evidence_deleted_at=null
        """,
        business,
        actor,
        legalName.strip(),
        noticeVersion,
        evidence.mode.equals("TEST"),
        evidence.retentionDays,
        evidence.retentionDays);
    db.update("delete from verification_document where business_id=?", business);
    encrypted.forEach((kind, bytes) ->
        db.update("insert into verification_document values(?,?,?)", business, kind, bytes));
    event(business, actor, "SUBMITTED", "PENDING", "");
    return own(jwt, business);
  }

  public void withdraw(Jwt jwt, UUID business, int revision) {
    UUID actor = owner(jwt, business);
    lock(business, revision);
    required(business);
    db.update("delete from verification_document where business_id=?", business);
    db.update(
        "update shop_verification set status='REVOKED',legal_name='[removed]',reason='Owner withdrew verification and deleted documents.',revision=revision+1,evidence_deleted_at=now() where business_id=?",
        business);
    event(
        business,
        actor,
        "WITHDRAWN",
        "REVOKED",
        "Owner withdrew verification and deleted documents.");
  }

  public List<Map<String, Object>> queue(Jwt jwt, String status, int page) {
    reviewer(jwt);
    if (!Set.of("PENDING", "VERIFIED", "CHANGES_REQUESTED", "REVOKED", "ALL").contains(status)
        || page < 0
        || page > 100000) throw error(400, "Invalid filter.");
    return db.queryForList(
        "select "
            + FIELDS
            + ",(select name from business_account where id=business_id) as \"businessName\" from shop_verification where (?='ALL' or status=?) order by submitted_at,business_id limit 25 offset ?",
        status,
        status,
        (long) page * 25);
  }

  public Map<String, Object> detail(Jwt jwt, UUID business) {
    reviewer(jwt);
    var result = new LinkedHashMap<>(required(business));
    result.putAll(
        db.queryForMap(
            "select name as \"businessName\",phone as \"shopPhone\",address as \"shopAddress\",city as \"shopCity\",country as \"shopCountry\" from business_account where id=?",
            business));
    return result;
  }

  private Map<String, Object> required(UUID business) {
    var row = state(business);
    if (row == null) throw error(404, "Verification not found.");
    return row;
  }

  public void decide(
      Jwt jwt,
      UUID business,
      int revision,
      String decision,
      String reason,
      boolean identityChecked,
      boolean shopChecked) {
    UUID actor = reviewer(jwt);
    if (!Set.of("VERIFIED", "CHANGES_REQUESTED", "REVOKED").contains(decision)
        || reason == null
        || reason.isBlank()
        || reason.length() > 500) throw error(400, "A decision reason is required.");
    if (Boolean.TRUE.equals(
        db.queryForObject(
            "select exists(select 1 from business_membership where business_id=? and user_id=?)",
            Boolean.class,
            business,
            actor))) throw new AccessDeniedException("A reviewer cannot decide their own shop.");
    lock(business, revision);
    var row = required(business);
    String old = (String) row.get("status");
    if (decision.equals("VERIFIED")
        && (!old.equals("PENDING")
            || !identityChecked
            || !shopChecked
            || !hasDocuments(business)
            || db.queryForObject(
                    "select count(distinct reason) from verification_event where business_id=? and actor_id=? and application_revision=? and action='DOCUMENT_VIEWED' and reason in ('ID_FRONT','ID_BACK','SHOP_PROOF')",
                    Integer.class,
                    business,
                    actor,
                    revision)
                != 3)) throw error(409, "Review all current evidence before approval.");
    if (decision.equals("REVOKED") && !old.equals("VERIFIED"))
      throw error(409, "Only verified shops can be revoked.");
    if (decision.equals("CHANGES_REQUESTED") && !old.equals("PENDING"))
      throw error(409, "Only pending submissions can be returned.");
    db.update(
        "update shop_verification set status=?,reason=?,reviewer_id=?,reviewed_at=now(),revision=revision+1,delete_after=now()+make_interval(days=>retention_days) where business_id=?",
        decision,
        reason.strip(),
        actor,
        business);
    event(business, actor, "REVIEWED", decision, reason.strip());
    db.update(
        "insert into account_notification(user_id,kind,reference) values(?,'VERIFICATION_UPDATED',?)",
        row.get("ownerId"),
        business.toString());
  }

  private boolean hasDocuments(UUID business) {
    return db.queryForObject(
                "select count(*) from verification_document where business_id=?",
                Integer.class,
                business)
            == 3
        && Boolean.TRUE.equals(
            db.queryForObject(
                "select delete_after>now() from shop_verification where business_id=?",
                Boolean.class,
                business));
  }

  public ResponseEntity<byte[]> document(Jwt jwt, UUID business, String kind, boolean admin) {
    UUID actor = admin ? reviewer(jwt) : owner(jwt, business);
    if (!Set.of("ID_FRONT", "ID_BACK", "SHOP_PROOF").contains(kind))
      throw error(404, "Document not found.");
    // Lock with cleanup/replacement so access logging always refers to the returned submission.
    db.queryForObject(
        "select id from business_account where id=? for update", UUID.class, business);
    var row = required(business);
    if (!admin && !actor.equals(row.get("ownerId")))
      throw new AccessDeniedException("Document access denied.");
    var encrypted =
        db
            .query(
                "select d.encrypted_bytes from verification_document d join shop_verification v using(business_id) where d.business_id=? and d.kind=? and v.delete_after>now()",
                (rs, n) -> rs.getBytes(1),
                business,
                kind)
            .stream()
            .findFirst()
            .orElseThrow(() -> error(404, "Document not found."));
    byte[] bytes = evidence.read(encrypted, business + ":" + kind);
    event(business, actor, "DOCUMENT_VIEWED", (String) row.get("status"), kind);
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .header("Pragma", "no-cache")
        .header("Content-Disposition", "inline; filename=verification.png")
        .header("X-Content-Type-Options", "nosniff")
        .contentType(MediaType.IMAGE_PNG)
        .body(bytes);
  }

  public List<Map<String, Object>> history(Jwt jwt, UUID business, boolean admin, int page) {
    if (admin) reviewer(jwt);
    else owner(jwt, business);
    if (page < 0 || page > 100000) throw error(400, "Invalid page.");
    return db.queryForList(
        "select action,status,reason,created_at as \"createdAt\" from verification_event where business_id=? order by created_at desc,id desc limit 25 offset ?",
        business,
        (long) page * 25);
  }

  public boolean verified(UUID business) {
    return Boolean.TRUE.equals(
        db.queryForObject(
            "select exists(select 1 from shop_verification v join user_account u on u.id=v.owner_id where v.business_id=? and v.status='VERIFIED' and not v.test_only and u.status='ACTIVE' and exists(select 1 from business_membership m where m.business_id=v.business_id and m.user_id=v.owner_id and m.role='OWNER'))",
            Boolean.class,
            business));
  }

  public boolean promotionRequired() {
    return evidence.promotionRequired;
  }

  public static final String VERIFIED_SQL =
      " exists(select 1 from shop_verification v join user_account vu on vu.id=v.owner_id where v.business_id=p.business_id and v.status='VERIFIED' and not v.test_only and vu.status='ACTIVE' and exists(select 1 from business_membership vm where vm.business_id=v.business_id and vm.user_id=v.owner_id and vm.role='OWNER')) ";

  @Scheduled(fixedDelayString = "${app.verification.cleanup-delay-ms:3600000}")
  public void purgeExpired() {
    String deletionRequested =
        "exists(select 1 from user_account u where u.id=v.owner_id and u.status='DELETION_REQUESTED')";
    String expired =
        "((v.evidence_deleted_at is null and v.delete_after<=now()) or (v.status<>'REVOKED' and "
            + deletionRequested
            + "))";
    var ids =
        db.queryForList(
            "select business_id from shop_verification v where "
                + expired
                + " order by business_id limit 100",
            UUID.class);
    for (UUID business : ids) {
      db.queryForObject(
          "select id from business_account where id=? for update", UUID.class, business);
      if (db.update(
              "update shop_verification v set evidence_deleted_at=coalesce(evidence_deleted_at,now()),legal_name='[removed]',revision=revision+1,status=case when "
                  + deletionRequested
                  + " then 'REVOKED' when status='PENDING' then 'CHANGES_REQUESTED' else status end,reason=case when "
                  + deletionRequested
                  + " then 'Owner requested account deletion.' when status='PENDING' then 'Documents expired before review. Submit new evidence.' else reason end where business_id=? and "
                  + expired,
              business)
          == 0) continue;
      db.update("delete from verification_document where business_id=?", business);
      event(
          business,
          null,
          "EVIDENCE_DELETED",
          (String) required(business).get("status"),
          "Evidence privacy deletion or retention period elapsed");
    }
  }

  private void event(UUID business, UUID actor, String action, String status, String reason) {
    db.update(
        "insert into verification_event(business_id,actor_id,action,status,reason,application_revision) select ?,?,?,?,?,revision from shop_verification where business_id=?",
        business,
        actor,
        action,
        status,
        reason,
        business);
  }

  private static ResponseStatusException error(int status, String reason) {
    return new ResponseStatusException(HttpStatus.valueOf(status), reason);
  }
}
