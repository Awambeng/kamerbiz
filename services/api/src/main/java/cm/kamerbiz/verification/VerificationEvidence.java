package cm.kamerbiz.verification;

import cm.kamerbiz.catalog.ProductImageValidator;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import javax.imageio.ImageIO;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Component
public class VerificationEvidence {
  private final SecretKeySpec key;
  private final SecureRandom random = new SecureRandom();
  public final String mode;
  public final String notice;
  public final String privacyContact;
  public final int retentionDays;
  public final boolean promotionRequired;

  public VerificationEvidence(
      @Value("${app.verification.mode:DISABLED}") String mode,
      @Value("${app.verification.encryption-key:}") String encodedKey,
      @Value("${app.verification.notice-version:}") String notice,
      @Value("${app.verification.retention-days:30}") int retentionDays,
      @Value("${app.verification.privacy-contact:}") String privacyContact,
      @Value("${app.verification.require-approved-for-promotion:false}")
          boolean promotionRequired) {
    if (!java.util.Set.of("DISABLED", "TEST", "LIVE").contains(mode)
        || retentionDays < 1
        || retentionDays > 90)
      throw new IllegalArgumentException("Invalid verification mode or retention period");
    if (mode.equals("LIVE")
        && (privacyContact.isBlank()
            || privacyContact.length() > 320
            || !privacyContact.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+")))
      throw new IllegalArgumentException(
          "Live verification requires a published privacy contact email");
    this.privacyContact = privacyContact;
    this.mode = mode;
    this.notice = notice;
    this.retentionDays = retentionDays;
    this.promotionRequired = promotionRequired;
    byte[] decoded = encodedKey.isBlank() ? null : Base64.getDecoder().decode(encodedKey);
    if (decoded != null && decoded.length != 32)
      throw new IllegalArgumentException("Verification requires a 32-byte encryption key");
    if (!mode.equals("DISABLED") && (decoded == null || notice.isBlank() || notice.length() > 80))
      throw new IllegalArgumentException(
          "Verification requires an encryption key and approved notice version");
    key = decoded == null ? null : new SecretKeySpec(decoded, "AES");
  }

  byte[] prepare(MultipartFile file, String context) {
    if (file == null || file.isEmpty() || file.getSize() > 5 * 1024 * 1024) throw invalid();
    try {
      byte[] source = file.getBytes();
      new ProductImageValidator().validate(source, file.getContentType());
      BufferedImage input = ImageIO.read(new ByteArrayInputStream(source));
      double ratio = Math.min(1, 2000.0 / Math.max(input.getWidth(), input.getHeight()));
      BufferedImage output =
          new BufferedImage(
              Math.max(1, (int) (input.getWidth() * ratio)),
              Math.max(1, (int) (input.getHeight() * ratio)),
              BufferedImage.TYPE_INT_RGB);
      Graphics2D g = output.createGraphics();
      try {
        g.setColor(Color.WHITE);
        g.fillRect(0, 0, output.getWidth(), output.getHeight());
        g.setRenderingHint(
            RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.drawImage(input, 0, 0, output.getWidth(), output.getHeight(), null);
      } finally {
        g.dispose();
      }
      var bytes = new ByteArrayOutputStream();
      ImageIO.write(output, "png", bytes);
      if (bytes.size() > 5 * 1024 * 1024) throw invalid();
      return crypt(Cipher.ENCRYPT_MODE, bytes.toByteArray(), context);
    } catch (IOException | IllegalArgumentException exception) {
      throw invalid();
    }
  }

  byte[] read(byte[] bytes, String context) {
    return crypt(Cipher.DECRYPT_MODE, bytes, context);
  }

  private byte[] crypt(int operation, byte[] input, String context) {
    if (key == null)
      throw new ResponseStatusException(
          HttpStatus.SERVICE_UNAVAILABLE, "Verification key is unavailable.");
    try {
      byte[] nonce = new byte[12];
      if (operation == Cipher.ENCRYPT_MODE) random.nextBytes(nonce);
      else {
        if (input.length < 28) throw new IllegalArgumentException();
        System.arraycopy(input, 0, nonce, 0, 12);
      }
      Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
      cipher.init(operation, key, new GCMParameterSpec(128, nonce));
      cipher.updateAAD(context.getBytes(StandardCharsets.UTF_8));
      if (operation == Cipher.ENCRYPT_MODE) {
        byte[] encrypted = cipher.doFinal(input);
        return ByteBuffer.allocate(12 + encrypted.length).put(nonce).put(encrypted).array();
      }
      return cipher.doFinal(input, 12, input.length - 12);
    } catch (Exception exception) {
      throw new ResponseStatusException(
          HttpStatus.SERVICE_UNAVAILABLE, "Verification document is unavailable.");
    }
  }

  private ResponseStatusException invalid() {
    return new ResponseStatusException(
        HttpStatus.BAD_REQUEST, "Use a readable JPEG, PNG or WebP under 5 MB.");
  }
}
