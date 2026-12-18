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

@SpringBootTest
@Transactional
class BusinessSetupIntegrationTest {
  @Autowired BusinessService businesses;
  @Autowired BusinessSetupController setup;
  @Autowired JdbcTemplate db;
  @Autowired jakarta.persistence.EntityManager entities;

  Jwt user() {
    return Jwt.withTokenValue("synthetic")
        .header("alg", "none")
        .issuer("https://pilot.test/identity")
        .subject(UUID.randomUUID().toString())
        .build();
  }

  UUID shop(Jwt owner) {
    UUID id =
        businesses.create(owner, new BusinessService.CreateBusinessRequest("Setup test")).id();
    entities.flush();
    return id;
  }

  @Test
  void readinessUsesCurrentShopDataAndExcludesUnavailableProductsAndUnpaidSales() {
    Jwt owner = user();
    UUID id = shop(owner);
    assertThat(setup.setup(owner, id))
        .isEqualTo(new BusinessSetupController.Setup(false, false, false, false));
    db.update("update business_account set city='Douala', phone='   ' where id=?", id);
    assertThat(setup.setup(owner, id).profileReady()).isFalse();
    db.update("update business_account set whatsapp='677000009' where id=?", id);
    assertThat(setup.setup(owner, id).profileReady()).isTrue();
    UUID product = UUID.randomUUID();
    db.update(
        "insert into product(id,business_id,product_code,name,price,stock_quantity) values (?,?,'SETUP','Setup item',1000,0)",
        product,
        id);
    assertThat(setup.setup(owner, id).productReady()).isFalse();
    db.update("update product set stock_quantity=2,archived=true where id=?", product);
    assertThat(setup.setup(owner, id).productReady()).isFalse();
    db.update("update product set archived=false,moderated=true where id=?", product);
    assertThat(setup.setup(owner, id).productReady()).isFalse();
    db.update("update product set moderated=false where id=?", product);
    assertThat(setup.setup(owner, id).productReady()).isTrue();
    db.update(
        "insert into vendor_payment_method(id,business_id,method_type,recipient_name,payment_number,enabled) values (?,?,'MTN_MOMO','Setup shop','677000009',false)",
        UUID.randomUUID(),
        id);
    assertThat(setup.setup(owner, id).paymentReady()).isFalse();
    db.update("update vendor_payment_method set enabled=true where business_id=?", id);
    assertThat(setup.setup(owner, id).paymentReady()).isTrue();
    UUID order = UUID.randomUUID();
    db.update(
        "insert into customer_order(id,business_id,reference,tracking_token_hash,customer_name,phone,fulfilment_method,total_amount,order_status) values (?,?,?,?, 'Test customer','677000009','PICKUP',1000,'COMPLETED')",
        order,
        id,
        "SETUP-" + order.toString().substring(0, 8),
        order.toString().replace("-", ""));
    assertThat(setup.setup(owner, id).saleCompleted()).isFalse();
    db.update("update customer_order set payment_status='VERIFIED' where id=?", order);
    assertThat(setup.setup(owner, id))
        .isEqualTo(new BusinessSetupController.Setup(true, true, true, true));
    db.update("update customer_order set refunded_amount=1000 where id=?", order);
    assertThat(setup.setup(owner, id).saleCompleted()).isFalse();
    db.update("update customer_order set refunded_amount=100 where id=?", order);
    assertThat(setup.setup(owner, id).saleCompleted()).isTrue();
    db.update("update customer_order set order_status='CANCELLED' where id=?", order);
    assertThat(setup.setup(owner, id).saleCompleted()).isFalse();
  }

  @Test
  void checklistIsOwnerOnlyAndIsolatedBetweenShops() {
    Jwt owner = user();
    UUID id = shop(owner);
    UUID second = shop(owner);
    db.update("update business_account set city='Douala',phone='677000009' where id=?", id);
    assertThat(setup.setup(owner, id).profileReady()).isTrue();
    assertThat(setup.setup(owner, second).profileReady()).isFalse();
    Jwt outsider = user();
    shop(outsider);
    assertThatThrownBy(() -> setup.setup(outsider, id)).isInstanceOf(AccessDeniedException.class);
    db.update("update business_membership set role='MANAGER' where business_id=?", id);
    entities.clear();
    assertThatThrownBy(() -> setup.setup(owner, id)).isInstanceOf(AccessDeniedException.class);
    db.update("update business_membership set role='STAFF' where business_id=?", id);
    entities.clear();
    assertThatThrownBy(() -> setup.setup(owner, id)).isInstanceOf(AccessDeniedException.class);
  }
}
