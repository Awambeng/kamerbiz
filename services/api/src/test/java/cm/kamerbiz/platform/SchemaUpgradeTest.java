package cm.kamerbiz.platform;

import static org.assertj.core.api.Assertions.*;

import java.util.UUID;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

@SpringBootTest
class SchemaUpgradeTest {
  @Autowired DataSource source;

  @Test
  void memorableAgentCodeMigrationPreservesOldAliases() throws Exception {
    String schema = "agent_upgrade_" + UUID.randomUUID().toString().replace("-", "");
    Flyway.configure()
        .dataSource(source)
        .schemas(schema)
        .defaultSchema(schema)
        .target("818")
        .load()
        .migrate();
    try (var connection = source.getConnection()) {
      connection.setSchema(schema);
      var sql = new JdbcTemplate(new SingleConnectionDataSource(connection, true));
      UUID user =
          sql.queryForObject(
              "INSERT INTO user_account(id,identity_issuer,identity_subject,display_name,created_at,updated_at) VALUES(gen_random_uuid(),'https://test.invalid',?,'Grace Example',now(),now()) RETURNING id",
              UUID.class,
              UUID.randomUUID().toString());
      sql.update(
          "INSERT INTO agent_profile(user_id,payout_phone,payout_name) VALUES(?,'+237600000001','Grace Example')",
          user);
      String original =
          sql.queryForObject(
              "SELECT sales_code FROM agent_profile WHERE user_id=?", String.class, user);
      Flyway.configure().dataSource(source).schemas(schema).defaultSchema(schema).load().migrate();
      assertThat(
              sql.queryForObject(
                  "SELECT sales_code FROM agent_profile WHERE user_id=?", String.class, user))
          .matches("GRACE-[0-9]{6}");
      assertThat(
              sql.queryForObject(
                  "SELECT legacy_sales_code FROM agent_profile WHERE user_id=?",
                  String.class,
                  user))
          .isEqualTo(original);
    } finally {
      new JdbcTemplate(source).execute("DROP SCHEMA " + schema + " CASCADE");
    }
  }

  @Test
  void populatedCheckoutSchemaUpgradesAndPreservesHistoricalRows() throws Exception {
    String schema = "pilot_upgrade_" + UUID.randomUUID().toString().replace("-", "");
    var start = Flyway.configure().dataSource(source).schemas(schema).defaultSchema(schema);
    start.target("12").load().migrate();
    try (var connection = source.getConnection()) {
      String originalSchema = connection.getSchema();
      try {
        connection.setSchema(schema);
        var sql = new JdbcTemplate(new SingleConnectionDataSource(connection, true));
        UUID store =
            sql.queryForObject(
                "insert into business_account(id,name,slug) values(gen_random_uuid(),'Upgrade fixture','upgrade') returning id",
                UUID.class);
        UUID item =
            sql.queryForObject(
                "insert into product(id,business_id,product_code,name,price) values(gen_random_uuid(),?,'TEST','Test',1500) returning id",
                UUID.class,
                store);
        UUID order =
            sql.queryForObject(
                "insert into customer_order(id,business_id,reference,tracking_token_hash,customer_name,phone,fulfilment_method,total_amount) values(gen_random_uuid(),?,'SYN','test-only','Synthetic','000','PICKUP',1500) returning id",
                UUID.class,
                store);
        sql.update(
            "insert into customer_order_item(id,order_id,product_id,product_name,unit_price,quantity,line_total) values(gen_random_uuid(),?,?,'Test',1500,1,1500)",
            order,
            item);
        var current =
            Flyway.configure().dataSource(source).schemas(schema).defaultSchema(schema).load();
        current.migrate();
        current.validate();
        assertThat(
                sql.queryForObject(
                    "select business_id from customer_order_item where order_id=?",
                    UUID.class,
                    order))
            .isEqualTo(store);
        assertThat(
                sql.queryForObject(
                    "select line_total from customer_order_item where order_id=?",
                    java.math.BigDecimal.class,
                    order))
            .isEqualByComparingTo("1500");
        assertThat(sql.queryForObject("select count(*) from agent_commission", Integer.class))
            .isZero();
        assertThat(
                sql.queryForObject(
                    "select refunded_amount from customer_order where id=?",
                    java.math.BigDecimal.class,
                    order))
            .isZero();
        String legacyInsert =
            "insert into customer_order_item(id,order_id,product_id,product_name,unit_price,quantity,line_total) values(gen_random_uuid(),?,?,'Test',1500,1,1500)";
        sql.update(legacyInsert, order, item);
        UUID foreignBusiness =
            sql.queryForObject(
                "insert into business_account(id,name,slug) values(gen_random_uuid(),'Other fixture','other') returning id",
                UUID.class);
        UUID foreignProduct =
            sql.queryForObject(
                "insert into product(id,business_id,product_code,name,price) values(gen_random_uuid(),?,'TEST','Other',1500) returning id",
                UUID.class,
                foreignBusiness);
        assertThatThrownBy(() -> sql.update(legacyInsert, order, foreignProduct))
            .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);

      } finally {
        connection.setSchema(originalSchema);
      }
    } finally {
      new JdbcTemplate(source).execute("drop schema " + schema + " cascade");
    }
  }
}
