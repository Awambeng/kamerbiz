package cm.kamerbiz.identity;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AdministrationService {
  private final JdbcTemplate db;
  private final IdentityService identities;

  public AdministrationService(JdbcTemplate db, IdentityService identities) {
    this.db = db;
    this.identities = identities;
  }

  private UUID admin(Jwt jwt) {
    UserAccount user = identities.synchronize(jwt);
    if (!identities.isPlatformAdmin(user))
      throw new AccessDeniedException("Administrator access required.");
    return user.getId();
  }

  @Transactional
  public Map<String, Object> summary(Jwt jwt) {
    admin(jwt);
    return db.queryForMap(
        """
        select (select count(*) from user_account) as users,
        (select count(*) from business_account) as businesses,
        (select count(*) from agent_profile a join user_account u on u.id=a.user_id where u.status='ACTIVE') as agents,
        (select count(*) from customer_order) as orders,
        (select count(*) from customer_order where order_status='COMPLETED') as "completedOrders",
        (select coalesce(sum(total_amount),0) from customer_order where payment_status='VERIFIED') as "verifiedOrderValue",
        (select count(distinct order_id) from agent_commission) as "attributedOrders",
        (select count(*) from agent_commission where status='DISPUTED') as disputes
        """);
  }

  enum Collection {
    USERS(
        "select id, display_name as \"displayName\",email,status from user_account order by created_at desc,id"),
    BUSINESSES("select id,name,slug,city from business_account order by created_at desc,id"),
    PRODUCTS(
        "select id,name,business_id as \"businessId\",moderated from product order by created_at desc,id"),
    ORDERS(
        "select id,reference,business_id as \"businessId\",order_status as status,payment_status as \"paymentStatus\",total_amount as total from customer_order order by created_at desc,id"),
    AGENTS(
        "select a.user_id as id,u.display_name as \"displayName\",u.status from agent_profile a join user_account u on u.id=a.user_id order by a.user_id"),
    COMMISSIONS(
        "select id,business_id as \"businessId\",agent_id as \"agentId\",amount,status from agent_commission order by id"),
    AUDIT(
        "select id,actor_id as \"actorId\",action,target_id as \"targetId\",previous_value as previous,new_value as current,reason,created_at as \"createdAt\" from platform_audit order by created_at desc,id");

    private final String query;

    Collection(String query) {
      this.query = query;
    }
  }

  static long offset(int page) {
    if (page < 0 || page > 100000) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    return (long) page * 50;
  }

  @Transactional
  public List<Map<String, Object>> list(Jwt jwt, Collection collection, int page) {
    admin(jwt);
    return db.queryForList(collection.query + " limit 50 offset ?", offset(page));
  }

  @Transactional
  public void status(Jwt jwt, UUID id, String status, String reason) {
    UUID actor = admin(jwt);
    if (actor.equals(id)) throw new ResponseStatusException(HttpStatus.CONFLICT);
    changeStatus(actor, id, status, reason, "ACCOUNT_STATUS");
  }

  @Transactional
  public void requestDeletion(Jwt jwt) {
    UUID user = identities.synchronize(jwt).getId();
    changeStatus(
        user, user, "DELETION_REQUESTED", "Account holder requested deletion", "REQUEST_DELETION");
  }

  private void changeStatus(UUID actor, UUID id, String status, String reason, String action) {
    var old =
        db.queryForList("select status from user_account where id=? for update", String.class, id);
    if (old.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    if (old.getFirst().equals(status)) return;
    db.update("update user_account set status=?,updated_at=now() where id=?", status, id);
    audit(actor, action, id, old.getFirst(), status, reason);
  }

  @Transactional
  public void moderate(Jwt jwt, UUID id, boolean hide, String reason) {
    UUID actor = admin(jwt);
    var old =
        db.queryForList("select moderated from product where id=? for update", Boolean.class, id);
    if (old.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    if (old.getFirst() == hide) return;
    db.update("update product set moderated=?,updated_at=now() where id=?", hide, id);
    audit(
        actor, "PRODUCT_MODERATION", id, old.getFirst().toString(), Boolean.toString(hide), reason);
  }

  private void audit(
      UUID actor, String action, UUID target, String previous, String current, String reason) {
    db.update(
        "insert into platform_audit(actor_id,action,target_id,previous_value,new_value,reason) values(?,?,?,?,?,?)",
        actor,
        action,
        target,
        previous,
        current,
        reason.strip());
  }
}
