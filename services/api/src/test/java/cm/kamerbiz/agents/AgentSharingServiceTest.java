package cm.kamerbiz.agents;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import cm.kamerbiz.catalog.ProductImageService;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import java.awt.image.BufferedImage;
import java.io.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import java.util.concurrent.*;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.*;

class AgentSharingServiceTest {
  final S3Client storage = mock(S3Client.class);
  final ProductImageService images = mock(ProductImageService.class);
  final AgentSharingService service =
      new AgentSharingService(
          mock(AgentNetworkService.class),
          mock(JdbcTemplate.class),
          images,
          storage,
          "products",
          "https://shop.example");

  AgentSharingService.Material material(String language, String image) {
    return new AgentSharingService.Material(
        new AgentSharingService.Details(
            UUID.randomUUID(),
            "Étoffe élégante 🧵 ".repeat(30),
            "Boutique de Douala ".repeat(20),
            new BigDecimal("1234567890.12"),
            "https://shop.example/api/v1/public/referrals/synthetic123",
            "caption",
            LocalDate.of(2026, 12, 18)),
        UUID.randomUUID(),
        image,
        language);
  }

  String qr(byte[] png) throws Exception {
    BufferedImage image = ImageIO.read(new ByteArrayInputStream(png));
    assertThat(image.getWidth()).isEqualTo(1080);
    assertThat(image.getHeight()).isEqualTo(1350);
    int[] pixels =
        image.getRGB(0, 0, image.getWidth(), image.getHeight(), null, 0, image.getWidth());
    return new MultiFormatReader()
        .decode(
            new BinaryBitmap(
                new HybridBinarizer(
                    new RGBLuminanceSource(image.getWidth(), image.getHeight(), pixels))))
        .getText();
  }

  @Test
  void bilingualCardsHaveDecodableReferralQrAndBoundedLongText() throws Exception {
    for (String language : new String[] {"en", "fr"}) {
      var source = material(language, null);
      var card = service.render(source);
      assertThat(card.photoIncluded()).isFalse();
      assertThat(qr(card.bytes())).isEqualTo(source.details().referralUrl());
      assertThat(card.bytes().length).isLessThan(2_000_000);
    }
    verifyNoInteractions(storage);
  }

  @Test
  void externalImageNeverMakesNetworkRequest() {
    var source = material("en", "http://169.254.169.254/latest/meta-data");
    when(images.managedObjectKey(source.businessId(), source.imageUrl()))
        .thenThrow(new IllegalArgumentException());
    assertThat(service.render(source).photoIncluded()).isFalse();
    verifyNoInteractions(storage);
  }

  @Test
  void managedCoverUsesBoundedReadAndUnavailableImageFallsBack() throws Exception {
    var source = material("fr", "https://cdn.example/photo.png");
    when(images.managedObjectKey(source.businessId(), source.imageUrl())).thenReturn("safe-key");
    var buffer = new ByteArrayOutputStream();
    ImageIO.write(new BufferedImage(100, 80, BufferedImage.TYPE_INT_RGB), "png", buffer);
    when(storage.getObjectAsBytes(any(GetObjectRequest.class)))
        .thenReturn(
            ResponseBytes.fromByteArray(
                GetObjectResponse.builder().contentType("image/png").build(),
                buffer.toByteArray()));
    assertThat(service.render(source).photoIncluded()).isTrue();
    verify(storage)
        .getObjectAsBytes(
            argThat((GetObjectRequest request) ->
                request.bucket().equals("products")
                    && request.range().equals("bytes=0-5242880")
                    && request
                            .overrideConfiguration()
                            .orElseThrow()
                            .apiCallTimeout()
                            .orElseThrow()
                            .toSeconds()
                        == 3));
    when(storage.getObjectAsBytes(any(GetObjectRequest.class)))
        .thenReturn(
            ResponseBytes.fromByteArray(
                GetObjectResponse.builder().contentType("image/png").build(),
                new byte[] {1, 2, 3}));
    assertThat(service.render(source).photoIncluded()).isFalse();
    when(storage.getObjectAsBytes(any(GetObjectRequest.class)))
        .thenThrow(new IllegalStateException("offline"));
    assertThat(service.render(source).photoIncluded()).isFalse();
  }

  @Test
  void renderSlotsBoundConcurrentWorkAndRecoverAfterFailure() throws Exception {
    var source = material("en", "managed");
    when(images.managedObjectKey(source.businessId(), source.imageUrl())).thenReturn("safe-key");
    var entered = new CountDownLatch(2);
    var release = new CountDownLatch(1);
    when(storage.getObjectAsBytes(any(GetObjectRequest.class)))
        .thenAnswer(invocation -> {
          entered.countDown();
          release.await(5, TimeUnit.SECONDS);
          throw new IllegalStateException("offline");
        });
    try (var pool = Executors.newFixedThreadPool(2)) {
      var first = pool.submit(() -> service.render(source));
      var second = pool.submit(() -> service.render(source));
      try {
        assertThat(entered.await(5, TimeUnit.SECONDS)).isTrue();
        assertThatThrownBy(() -> service.render(source))
            .isInstanceOfSatisfying(
                ResponseStatusException.class,
                e -> assertThat(e.getStatusCode().value()).isEqualTo(429));
      } finally {
        release.countDown();
      }
      first.get(10, TimeUnit.SECONDS);
      second.get(10, TimeUnit.SECONDS);
    }
    assertThat(service.render(material("en", null)).bytes()).isNotEmpty();
  }

  @Test
  void rejectsOriginsWithEmbeddedCredentialsPathsOrScripts() {
    for (String origin :
        new String[] {
          "https://user:password@example.com",
          "https://example.com/path",
          "javascript:alert(1)",
          "https://example.com?x=1"
        })
      assertThatThrownBy(() -> new AgentSharingService(null, null, null, null, "products", origin))
          .isInstanceOf(IllegalArgumentException.class);
  }
}
