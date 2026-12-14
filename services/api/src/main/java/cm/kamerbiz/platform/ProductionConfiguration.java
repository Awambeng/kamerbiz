package cm.kamerbiz.platform;

import java.net.URI;
import java.util.Set;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;

@Configuration
@Profile("production")
class ProductionConfiguration {
  ProductionConfiguration(Environment settings) {
    for (String key :
        new String[] {
          "app.security.issuer-uri",
          "app.security.jwk-set-uri",
          "app.security.allowed-origin",
          "app.storage.endpoint",
          "app.storage.public-base-url"
        }) {
      URI address = URI.create(settings.getRequiredProperty(key));
      if (!"https".equalsIgnoreCase(address.getScheme())
          || address.getHost() == null
          || address.getUserInfo() != null)
        throw new IllegalStateException("Configure an HTTPS origin for " + key);
    }
    String products = settings.getRequiredProperty("app.storage.bucket");
    String evidence = settings.getRequiredProperty("app.storage.payment-evidence-bucket");
    if (products.isBlank() || evidence.isBlank() || products.equals(evidence))
      throw new IllegalStateException("Product and evidence buckets require separate names.");
    for (String key :
        new String[] {
          "spring.datasource.password", "app.storage.access-key", "app.storage.secret-key"
        }) {
      String value = settings.getRequiredProperty(key);
      if (value.isBlank() || Set.of("minioadmin", "local-only-change-me").contains(value))
        throw new IllegalStateException("Supply a production credential for " + key);
    }
  }
}
