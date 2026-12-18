package cm.kamerbiz.messaging;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import javax.crypto.Cipher;
import javax.crypto.spec.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Component
public class WhatsAppGateway {
  private final HttpClient http =
      HttpClient.newBuilder()
          .connectTimeout(Duration.ofSeconds(10))
          .followRedirects(HttpClient.Redirect.NEVER)
          .build();
  private final ObjectMapper mapper = new ObjectMapper();
  private final String key, version, appSecret, verifyToken;

  public WhatsAppGateway(
      @Value("${app.whatsapp.encryption-key:}") String key,
      @Value("${app.whatsapp.graph-version:v26.0}") String version,
      @Value("${app.whatsapp.app-secret:}") String appSecret,
      @Value("${app.whatsapp.verify-token:}") String verifyToken) {
    this.key = key;
    this.version = version;
    this.appSecret = appSecret;
    this.verifyToken = verifyToken;
  }

  public boolean configured() {
    return !key.isBlank() && !appSecret.isBlank() && !verifyToken.isBlank();
  }

  public String verifyToken() {
    return verifyToken;
  }

  public String appSecret() {
    return appSecret;
  }

  public String encrypt(String token) {
    return crypt(token, true);
  }

  public String decrypt(String token) {
    return crypt(token, false);
  }

  private String crypt(String value, boolean encrypt) {
    try {
      byte[] secret = Base64.getDecoder().decode(key);
      if (secret.length != 32) throw new IllegalStateException();
      byte[] nonce = new byte[12];
      byte[] input;
      if (encrypt) {
        new java.security.SecureRandom().nextBytes(nonce);
        input = value.getBytes(java.nio.charset.StandardCharsets.UTF_8);
      } else {
        byte[] data = Base64.getDecoder().decode(value);
        System.arraycopy(data, 0, nonce, 0, 12);
        input = Arrays.copyOfRange(data, 12, data.length);
      }
      var cipher = Cipher.getInstance("AES/GCM/NoPadding");
      cipher.init(
          encrypt ? Cipher.ENCRYPT_MODE : Cipher.DECRYPT_MODE,
          new SecretKeySpec(secret, "AES"),
          new GCMParameterSpec(128, nonce));
      byte[] result = cipher.doFinal(input);
      if (!encrypt) return new String(result, java.nio.charset.StandardCharsets.UTF_8);
      return Base64.getEncoder()
          .encodeToString(
              java.nio.ByteBuffer.allocate(12 + result.length).put(nonce).put(result).array());
    } catch (Exception e) {
      throw new IllegalStateException("WhatsApp credential encryption is unavailable.");
    }
  }

  JsonNode request(String path, String token, Object payload) throws Exception {
    if (!version.matches("v[0-9]+\\.[0-9]+"))
      throw new IllegalStateException("Invalid Graph version.");
    var request =
        HttpRequest.newBuilder(URI.create("https://graph.facebook.com/" + version + "/" + path))
            .timeout(Duration.ofSeconds(20))
            .header("Authorization", "Bearer " + token);
    if (payload == null) request.GET();
    else
      request
          .header("Content-Type", "application/json")
          .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(payload)));
    var response = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
    if (response.statusCode() / 100 != 2) throw new ProviderFailure(response.statusCode());
    return mapper.readTree(response.body());
  }

  public record Verified(String number, String orderPreview, String followPreview) {}

  public Verified verify(
      String phone, String account, String token, String order, String follow, String language)
      throws Exception {
    var numbers =
        request(account + "/phone_numbers?fields=id,display_phone_number&limit=100", token, null);
    String number = null;
    for (var n : numbers.path("data"))
      if (n.path("id").asText().equals(phone)) number = n.path("display_phone_number").asText();
    if (number == null)
      throw new IllegalArgumentException("Business phone does not belong to this account.");
    var previews = new ArrayList<String>();
    for (var spec :
        List.of(new String[] {order, "UTILITY", "5"}, new String[] {follow, "MARKETING", "2"})) {
      var templates =
          request(account + "/message_templates?name=" + spec[0] + "&limit=100", token, null);
      boolean valid = false;
      for (var t : templates.path("data")) {
        if (!t.path("name").asText().equals(spec[0])
            || !t.path("language").asText().equals(language)
            || !t.path("status").asText().equals("APPROVED")
            || !t.path("category").asText().equals(spec[1])) continue;
        var components = t.path("components");
        if (components.size() != 1 || !components.get(0).path("type").asText().equals("BODY"))
          continue;
        String body = components.get(0).path("text").asText();
        var matcher = java.util.regex.Pattern.compile("\\{\\{([^}]+)}}").matcher(body);
        var params = new HashSet<String>();
        while (matcher.find()) params.add(matcher.group(1));
        var expected = new HashSet<String>();
        for (int i = 1; i <= Integer.parseInt(spec[2]); i++) expected.add(String.valueOf(i));
        valid = params.equals(expected);
        if (valid) previews.add(body);
      }
      if (!valid)
        throw new IllegalArgumentException(
            "Check the approved template category, language and body parameters.");
    }
    return new Verified(number, previews.get(0), previews.get(1));
  }

  public String send(
      String phoneId,
      String cipher,
      String recipient,
      String template,
      String language,
      List<String> values,
      UUID id)
      throws Exception {
    var params = values.stream().map(value -> Map.of("type", "text", "text", value)).toList();
    var body =
        Map.of(
            "messaging_product",
            "whatsapp",
            "to",
            recipient,
            "type",
            "template",
            "biz_opaque_callback_data",
            id.toString(),
            "template",
            Map.of(
                "name",
                template,
                "language",
                Map.of("code", language),
                "components",
                List.of(Map.of("type", "body", "parameters", params))));
    String result =
        request(phoneId + "/messages", decrypt(cipher), body)
            .path("messages")
            .path(0)
            .path("id")
            .asText();
    if (result.isBlank()) throw new IllegalStateException("Missing provider response.");
    return result;
  }

  static class ProviderFailure extends Exception {
    final int status;

    ProviderFailure(int status) {
      this.status = status;
    }
  }
}
