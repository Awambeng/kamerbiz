package cm.kamerbiz.customers;

import static org.assertj.core.api.Assertions.*;

import cm.kamerbiz.business.BusinessService;
import java.time.*;
import java.util.*;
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
class CustomerDirectoryIntegrationTest {
  @Autowired JdbcTemplate db;
  @Autowired BusinessService shops;
  @Autowired CustomerController crm;
  @Autowired jakarta.persistence.EntityManager entities;

  UUID purchase(UUID business, String name, String phone, int days, int refunded) {
    return db.queryForObject(
        """
        insert into customer_order(id,business_id,reference,tracking_token_hash,customer_name,phone,fulfilment_method,total_amount,
          refunded_amount,order_status,payment_status,created_at,updated_at)
        values(gen_random_uuid(),?,left(gen_random_uuid()::text,32),gen_random_uuid()::text,?,?,'PICKUP',1000,?,'COMPLETED','VERIFIED',
          now()-make_interval(days=>?),now()-make_interval(days=>?)) returning id
        """,
        UUID.class,
        business,
        name,
        phone,
        refunded,
        days,
        days);
  }

  @Test
  void matchingRefundsConsentCooldownAndCorrectionsStayWithinShop() {
    var owner =
        Jwt.withTokenValue("synthetic")
            .header("alg", "none")
            .issuer("https://pilot.test/identity")
            .subject(UUID.randomUUID().toString())
            .build();
    var business =
        shops.create(owner, new BusinessService.CreateBusinessRequest("Retention test")).id();
    entities.flush();
    purchase(business, "Jo", "677000123", 80, 100);
    purchase(business, "jo", "+237 677 000 123", 40, 0);
    purchase(business, "JO", "00237677000123", 2, 1000);
    var person =
        crm.list(owner, business, CustomerController.Segment.RETURNING, "", 0).entries().getFirst();
    var id = (UUID) person.get("id");
    assertThat(person.get("purchases")).isEqualTo(2L);
    assertThat(person.get("spend").toString()).isEqualTo("1900.00");
    assertThat(person.get("due")).isEqualTo(false);
    crm.preference(
        owner,
        business,
        id,
        new CustomerController.Preference(true, "Customer requested WhatsApp follow-up in store"));
    assertThat(crm.list(owner, business, CustomerController.Segment.DUE, "", 0).entries())
        .hasSize(1);
    UUID shared = purchase(business, "Other buyer", "677000123", 50, 0);
    assertThat(crm.list(owner, business, CustomerController.Segment.DUE, "", 0).entries())
        .isEmpty();
    var other =
        (UUID)
            crm.list(owner, business, CustomerController.Segment.FIRST, "Other buyer", 0)
                .entries()
                .getFirst()
                .get("id");
    crm.correct(
        owner,
        business,
        other,
        shared,
        new CustomerController.Correction("Other buyer", "677000456"));
    crm.followUp(owner, business, id, CustomerController.Action.CONTACTED);
    assertThatThrownBy(() -> crm.followUp(owner, business, id, CustomerController.Action.CONTACTED))
        .isInstanceOf(ResponseStatusException.class);
    crm.preference(
        owner, business, id, new CustomerController.Preference(false, "Customer opted out"));
    assertThat(crm.details(owner, business, id, 0).customer().get("opted_in")).isEqualTo(false);
    db.update(
        "update customer_follow_up set recorded_at=now()-interval '1 day' where business_id=?",
        business);
    purchase(business, "Jo", "677000123", 0, 0);
    var stats = crm.insights(owner, business, YearMonth.now(ZoneId.of("Africa/Douala")));
    assertThat(stats.get("returning")).isEqualTo(1L);
    assertThat(stats.get("follow_up_revenue").toString()).isEqualTo("1000.00");
    assertThatThrownBy(() -> crm.details(owner, UUID.randomUUID(), id, 0))
        .isInstanceOf(AccessDeniedException.class);
  }
}
