package cm.kamerbiz.messaging;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.*;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

class WhatsAppGatewayTest {
  @Test
  void encryptedCredentialsAreRandomizedAndAuthenticated() {
    var gateway =
        new WhatsAppGateway(
            Base64.getEncoder().encodeToString(new byte[32]), "v26.0", "secret", "verify");
    var first = gateway.encrypt("test-token");
    var second = gateway.encrypt("test-token");
    assertThat(first).isNotEqualTo(second).doesNotContain("test-token");
    assertThat(gateway.decrypt(first)).isEqualTo("test-token");
    byte[] bytes = Base64.getDecoder().decode(first);
    bytes[bytes.length - 1] ^= 1;
    assertThatThrownBy(() -> gateway.decrypt(Base64.getEncoder().encodeToString(bytes)))
        .isInstanceOf(IllegalStateException.class);
  }

  @Test
  void verifiesApprovedTemplateContractsAndBuildsSendPayload() throws Exception {
    var mapper = new ObjectMapper();
    var gateway =
        spy(
            new WhatsAppGateway(
                Base64.getEncoder().encodeToString(new byte[32]), "v26.0", "secret", "verify"));
    doReturn(
            mapper.readTree(
                "{\"data\":[{\"id\":\"123456\",\"display_phone_number\":\"+237677000123\"}]}"))
        .when(gateway)
        .request(
            eq("234567/phone_numbers?fields=id,display_phone_number&limit=100"),
            eq("token"),
            isNull());
    doReturn(
            mapper.readTree(
                "{\"data\":[{\"name\":\"orders\",\"language\":\"en\",\"status\":\"APPROVED\",\"category\":\"UTILITY\",\"components\":[{\"type\":\"BODY\",\"text\":\"{{1}} {{2}} {{3}} {{4}} {{5}}\"}]}]}"))
        .when(gateway)
        .request(eq("234567/message_templates?name=orders&limit=100"), eq("token"), isNull());
    doReturn(
            mapper.readTree(
                "{\"data\":[{\"name\":\"follow\",\"language\":\"en\",\"status\":\"APPROVED\",\"category\":\"MARKETING\",\"components\":[{\"type\":\"BODY\",\"text\":\"Hi {{1}} from {{2}}. STOP to unsubscribe.\"}]}]}"))
        .when(gateway)
        .request(eq("234567/message_templates?name=follow&limit=100"), eq("token"), isNull());
    assertThat(gateway.verify("123456", "234567", "token", "orders", "follow", "en").number())
        .isEqualTo("+237677000123");
    assertThatThrownBy(() -> gateway.verify("999999", "234567", "token", "orders", "follow", "en"))
        .isInstanceOf(IllegalArgumentException.class);
    var response = mapper.readTree("{\"messages\":[{\"id\":\"wamid.fixture\"}]}");
    doReturn(response).when(gateway).request(eq("123456/messages"), eq("token"), any());
    var id = UUID.randomUUID();
    assertThat(
            gateway.send(
                "123456",
                gateway.encrypt("token"),
                "237677000123",
                "follow",
                "en",
                List.of("Jo", "Shop"),
                id))
        .isEqualTo("wamid.fixture");
    verify(gateway)
        .request(
            eq("123456/messages"),
            eq("token"),
            argThat(body -> {
              var node = mapper.valueToTree(body);
              return node.path("to").asText().equals("237677000123")
                  && node.path("biz_opaque_callback_data").asText().equals(id.toString())
                  && node.path("template")
                      .path("components")
                      .path(0)
                      .path("parameters")
                      .path(0)
                      .path("text")
                      .asText()
                      .equals("Jo");
            }));
  }
}
