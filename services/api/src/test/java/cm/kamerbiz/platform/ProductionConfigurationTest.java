package cm.kamerbiz.platform;

import static org.assertj.core.api.Assertions.*;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class ProductionConfigurationTest {
  @Test
  void validatesPublicEndpointsCredentialsAndSeparatePrivateEvidenceBucket() {
    var env = new MockEnvironment();
    for (var key :
        new String[] {
          "app.security.issuer-uri",
          "app.security.jwk-set-uri",
          "app.security.allowed-origin",
          "app.storage.endpoint",
          "app.storage.public-base-url"
        }) env.setProperty(key, "https://synthetic.example.test");
    for (var key :
        new String[] {
          "spring.datasource.password", "app.storage.access-key", "app.storage.secret-key"
        }) env.setProperty(key, "synthetic-test-value");
    env.setProperty("app.storage.bucket", "images");
    env.setProperty("app.storage.payment-evidence-bucket", "evidence");
    assertThatCode(() -> new ProductionConfiguration(env)).doesNotThrowAnyException();
    env.setProperty("app.storage.payment-evidence-bucket", "images");
    assertThatThrownBy(() -> new ProductionConfiguration(env))
        .hasMessageContaining("separate names");
    env.setProperty("app.storage.payment-evidence-bucket", "evidence");
    env.setProperty("spring.datasource.password", "local-only-change-me");
    assertThatThrownBy(() -> new ProductionConfiguration(env))
        .hasMessageContaining("production credential");
    env.setProperty("app.security.issuer-uri", "http://insecure.example.test");
    assertThatThrownBy(() -> new ProductionConfiguration(env)).hasMessageContaining("HTTPS");
  }
}
