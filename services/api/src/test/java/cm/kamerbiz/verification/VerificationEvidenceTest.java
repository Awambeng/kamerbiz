package cm.kamerbiz.verification;

import static org.assertj.core.api.Assertions.*;

import java.awt.image.BufferedImage;
import java.io.*;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

class VerificationEvidenceTest {
  private final String key = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

  @Test
  void liveModeRequiresKeyNoticePrivacyContactAndBoundedRetention() {
    assertThatThrownBy(
            () -> new VerificationEvidence("LIVE", "", "v1", 30, "privacy@example.invalid", true))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(
            () -> new VerificationEvidence("LIVE", key, "", 30, "privacy@example.invalid", true))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> new VerificationEvidence("LIVE", key, "v1", 30, "", true))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(
            () -> new VerificationEvidence("LIVE", key, "v1", 91, "privacy@example.invalid", true))
        .isInstanceOf(IllegalArgumentException.class);
  }

  @Test
  void encryptionUsesFreshNoncesAndBindsShopAndDocumentKind() throws Exception {
    var evidence = new VerificationEvidence("TEST", key, "test", 30, "", false);
    var source = image(100, 100);
    byte[] first = evidence.prepare(source, "shop-a:ID_FRONT"),
        second = evidence.prepare(source, "shop-a:ID_FRONT");
    assertThat(first).isNotEqualTo(second);
    assertThat(evidence.read(first, "shop-a:ID_FRONT"))
        .isEqualTo(evidence.read(second, "shop-a:ID_FRONT"));
    assertThatThrownBy(() -> evidence.read(first, "shop-b:ID_FRONT"))
        .isInstanceOf(ResponseStatusException.class);
    assertThatThrownBy(() -> evidence.read(first, "shop-a:ID_BACK"))
        .isInstanceOf(ResponseStatusException.class);
  }

  @Test
  void oversizedDecodedDimensionsAreReducedAndMimeMismatchIsRejected() throws Exception {
    var evidence = new VerificationEvidence("TEST", key, "test", 30, "", false);
    var input = image(3000, 600);
    byte[] encoded = evidence.prepare(input, "shop:ID_FRONT");
    var decoded = ImageIO.read(new ByteArrayInputStream(evidence.read(encoded, "shop:ID_FRONT")));
    assertThat(decoded.getWidth()).isEqualTo(2000);
    assertThat(decoded.getHeight()).isEqualTo(400);
    assertThatThrownBy(() ->
            evidence.prepare(
                new MockMultipartFile("front", "x.jpg", "image/jpeg", input.getBytes()),
                "shop:ID_FRONT"))
        .isInstanceOf(ResponseStatusException.class);
  }

  MockMultipartFile image(int width, int height) throws Exception {
    var buffer = new ByteArrayOutputStream();
    ImageIO.write(new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB), "png", buffer);
    return new MockMultipartFile("front", "fictional.png", "image/png", buffer.toByteArray());
  }
}
