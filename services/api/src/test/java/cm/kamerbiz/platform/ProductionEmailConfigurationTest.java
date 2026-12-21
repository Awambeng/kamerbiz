package cm.kamerbiz.platform;

import static org.assertj.core.api.Assertions.*;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class ProductionEmailConfigurationTest {
  MockEnvironment base() {
    var env = new MockEnvironment();
    for (String key :
        new String[] {
          "app.security.issuer-uri",
          "app.security.jwk-set-uri",
          "app.security.allowed-origin",
          "app.storage.endpoint",
          "app.storage.public-base-url"
        }) env.setProperty(key, "https://example.test");
    env.setProperty("app.storage.bucket", "products");
    env.setProperty("app.storage.payment-evidence-bucket", "private");
    for (String key :
        new String[] {
          "spring.datasource.password", "app.storage.access-key", "app.storage.secret-key"
        }) env.setProperty(key, "synthetic-production-fixture");
    return env;
  }

  @Test
  void optionalEmailDoesNotPreventNonEmailCommerceFromStarting() {
    assertThatCode(() -> new ProductionConfiguration(base())).doesNotThrowAnyException();
  }

  @Test
  void enabledProductionMailRequiresConfiguredCredentialsAndAuthenticatedTls() {
    var env = base().withProperty("app.notifications.email-enabled", "true");
    assertThatThrownBy(() -> new ProductionConfiguration(env))
        .isInstanceOf(IllegalStateException.class);
    env.setProperty("spring.mail.host", "smtp.example.test");
    env.setProperty("spring.mail.username", "synthetic");
    env.setProperty("spring.mail.password", "synthetic-only");
    env.setProperty("app.notifications.sender", "alerts@example.test");
    env.setProperty("spring.mail.properties.mail.smtp.auth", "true");
    env.setProperty("spring.mail.properties.mail.smtp.starttls.required", "true");
    assertThatCode(() -> new ProductionConfiguration(env)).doesNotThrowAnyException();
    env.setProperty("spring.mail.properties.mail.smtp.starttls.required", "false");
    assertThatThrownBy(() -> new ProductionConfiguration(env))
        .isInstanceOf(IllegalStateException.class);
    env.setProperty("spring.mail.properties.mail.smtp.starttls.required", "true");
    env.setProperty("spring.mail.password", "");
    assertThatThrownBy(() -> new ProductionConfiguration(env))
        .isInstanceOf(IllegalStateException.class);
  }
}
