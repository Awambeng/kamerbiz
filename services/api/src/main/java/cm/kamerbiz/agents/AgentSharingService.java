package cm.kamerbiz.agents;

import cm.kamerbiz.catalog.ProductImageService;
import cm.kamerbiz.catalog.ProductImageValidator;
import com.fasterxml.jackson.annotation.JsonFormat;
import com.google.zxing.*;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.*;
import java.math.BigDecimal;
import java.net.URI;
import java.text.NumberFormat;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.List;
import java.util.concurrent.Semaphore;
import javax.imageio.ImageIO;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;

@Service
public class AgentSharingService {
  private final AgentNetworkService agents;
  private final JdbcTemplate db;
  private final ProductImageService images;
  private final S3Client storage;
  private final String bucket, origin;
  private final Semaphore rendering = new Semaphore(2);

  public AgentSharingService(
      AgentNetworkService agents,
      JdbcTemplate db,
      ProductImageService images,
      S3Client storage,
      @Value("${app.storage.bucket}") String bucket,
      @Value("${app.security.allowed-origin}") String origin) {
    this.agents = agents;
    this.db = db;
    this.images = images;
    this.storage = storage;
    this.bucket = bucket;
    URI parsed = URI.create(origin);
    if (!Set.of("http", "https").contains(parsed.getScheme())
        || parsed.getHost() == null
        || parsed.getUserInfo() != null
        || parsed.getQuery() != null
        || parsed.getFragment() != null
        || !(parsed.getPath().isEmpty() || parsed.getPath().equals("/")))
      throw new IllegalArgumentException("A canonical web origin is required for sharing cards");
    this.origin = origin.replaceAll("/+$", "");
  }

  public record Details(
      UUID productId,
      String name,
      String businessName,
      @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal price,
      String referralUrl,
      String caption,
      LocalDate checkedOn) {}

  public record Material(Details details, UUID businessId, String imageUrl, String language) {}

  public record Card(byte[] bytes, boolean photoIncluded) {}

  @Transactional
  public Material material(Jwt jwt, UUID product, String language) {
    if (!Set.of("en", "fr").contains(language))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose English or French.");
    String referral = agents.link(jwt, product).url();
    return db.queryForObject(
        "select p.name,p.price,p.business_id,p.image_url,b.name from product p join business_account b on b.id=p.business_id where p.id=?",
        (rs, n) -> {
          String url = origin + referral, name = rs.getString(1), seller = rs.getString(5);
          BigDecimal price = rs.getBigDecimal(2);
          String caption =
              name
                  + "\n"
                  + (language.equals("fr") ? "Vendu par " : "Sold by ")
                  + seller
                  + "\n"
                  + price(price)
                  + "\n"
                  + url
                  + "\n"
                  + (language.equals("fr")
                      ? "Prix et disponibilité à confirmer dans la boutique."
                      : "Check the latest price and availability in the shop.");
          return new Material(
              new Details(
                  product,
                  name,
                  seller,
                  price,
                  url,
                  caption,
                  LocalDate.now(ZoneId.of("Africa/Douala"))),
              rs.getObject(3, UUID.class),
              rs.getString(4),
              language);
        },
        product);
  }

  private static String price(BigDecimal price) {
    NumberFormat format = NumberFormat.getNumberInstance(Locale.FRANCE);
    format.setMaximumFractionDigits(2);
    return format.format(price).replace('\u202f', ' ').replace('\u00a0', ' ') + " FCFA";
  }

  public Card render(Material material) {
    if (!rendering.tryAcquire())
      throw new ResponseStatusException(
          HttpStatus.TOO_MANY_REQUESTS, "Card generation is busy. Try again shortly.");
    try {
      return draw(material);
    } finally {
      rendering.release();
    }
  }

  private BufferedImage cover(Material material) {
    if (material.imageUrl() == null) return null;
    try {
      String key = images.managedObjectKey(material.businessId(), material.imageUrl());
      var result =
          storage.getObjectAsBytes(
              GetObjectRequest.builder()
                  .bucket(bucket)
                  .key(key)
                  .range("bytes=0-5242880")
                  .overrideConfiguration(c ->
                      c.apiCallTimeout(Duration.ofSeconds(3))
                          .apiCallAttemptTimeout(Duration.ofSeconds(2)))
                  .build());
      byte[] bytes = result.asByteArray();
      if (bytes.length > 5 * 1024 * 1024) return null;
      new ProductImageValidator().validate(bytes, result.response().contentType());
      return ImageIO.read(new ByteArrayInputStream(bytes));
    } catch (RuntimeException | IOException exception) {
      return null;
    }
  }

  private Card draw(Material material) {
    boolean fr = material.language().equals("fr");
    Details details = material.details();
    BufferedImage output = new BufferedImage(1080, 1350, BufferedImage.TYPE_INT_RGB);
    Graphics2D g = output.createGraphics();
    boolean included = false;
    try {
      g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
      g.setRenderingHint(
          RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
      g.setRenderingHint(
          RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
      Color forest = new Color(36, 82, 61),
          orange = new Color(244, 119, 33),
          paper = new Color(248, 246, 241),
          ink = new Color(35, 37, 34);
      g.setColor(paper);
      g.fillRect(0, 0, 1080, 1350);
      g.setColor(forest);
      g.fillRect(0, 0, 1080, 112);
      g.setColor(Color.WHITE);
      font(g, Font.BOLD, 40);
      g.drawString("KamerBiz", 56, 73);
      g.setColor(orange);
      g.fillOval(1001, 37, 24, 24);
      g.setColor(Color.WHITE);
      g.fillRoundRect(48, 144, 984, 520, 28, 28);
      var photo = cover(material);
      if (photo != null) {
        double scale = Math.min(936.0 / photo.getWidth(), 472.0 / photo.getHeight());
        int width = (int) (photo.getWidth() * scale), height = (int) (photo.getHeight() * scale);
        g.drawImage(photo, 540 - width / 2, 404 - height / 2, width, height, null);
        included = true;
      } else {
        g.setColor(forest);
        g.fillRoundRect(350, 214, 380, 380, 60, 60);
        g.setColor(Color.WHITE);
        font(g, Font.BOLD, 180);
        String first =
            details.name().isBlank()
                ? "K"
                : details
                    .name()
                    .substring(0, details.name().offsetByCodePoints(0, 1))
                    .toUpperCase(Locale.ROOT);
        g.drawString(first, 540 - g.getFontMetrics().stringWidth(first) / 2, 465);
        g.setColor(orange);
        g.fillOval(664, 240, 32, 32);
      }
      g.setColor(forest);
      font(g, Font.PLAIN, 28);
      wrapped(g, (fr ? "Vendu par " : "Sold by ") + details.businessName(), 64, 720, 952, 2, 36);
      g.setColor(ink);
      font(g, Font.BOLD, 48);
      wrapped(g, details.name(), 64, 830, 952, 2, 60);
      String amount = price(details.price());
      int size = 64;
      font(g, Font.BOLD, size);
      while (g.getFontMetrics().stringWidth(amount) > 952 && size > 28) font(g, Font.BOLD, --size);
      g.drawString(amount, 64, 990);
      g.setColor(new Color(220, 218, 211));
      g.drawLine(64, 1022, 1016, 1022);
      int qrSize = 300, qrX = 724, qrY = 1030;
      var qr =
          new QRCodeWriter()
              .encode(
                  details.referralUrl(),
                  BarcodeFormat.QR_CODE,
                  qrSize,
                  qrSize,
                  Map.of(
                      EncodeHintType.ERROR_CORRECTION,
                      ErrorCorrectionLevel.M,
                      EncodeHintType.MARGIN,
                      4));
      for (int y = 0; y < qrSize; y++)
        for (int x = 0; x < qrSize; x++) {
          g.setColor(qr.get(x, y) ? Color.BLACK : Color.WHITE);
          g.fillRect(qrX + x, qrY + y, 1, 1);
        }
      g.setColor(forest);
      font(g, Font.BOLD, 36);
      wrapped(g, fr ? "Découvrez ce produit" : "Discover this product", 64, 1100, 620, 2, 46);
      font(g, Font.PLAIN, 28);
      wrapped(
          g,
          fr ? "Scannez pour acheter auprès de la boutique." : "Scan to buy from the shop.",
          64,
          1200,
          620,
          2,
          38);
      g.setColor(new Color(78, 82, 77));
      font(g, Font.PLAIN, 21);
      g.drawString(
          (fr ? "Prix vérifié le " : "Price checked ")
              + details
                  .checkedOn()
                  .format(
                      DateTimeFormatter.ofPattern("d MMM uuuu", fr ? Locale.FRANCE : Locale.UK)),
          64,
          1307);
      g.drawString(
          fr
              ? "Consultez le prix et la disponibilité actuels en boutique."
              : "Check the latest price and availability in the shop.",
          64,
          1336);
      var buffer = new ByteArrayOutputStream();
      ImageIO.write(output, "png", buffer);
      return new Card(buffer.toByteArray(), included);
    } catch (IOException | WriterException exception) {
      throw new ResponseStatusException(
          HttpStatus.SERVICE_UNAVAILABLE, "The product card could not be prepared.");
    } finally {
      g.dispose();
    }
  }

  private static void font(Graphics2D g, int style, int size) {
    g.setFont(new Font(Font.SANS_SERIF, style, size));
  }

  private static void wrapped(
      Graphics2D g, String source, int x, int y, int width, int maxLines, int lineHeight) {
    String text = source.replaceAll("\\s+", " ").strip();
    List<String> lines = new ArrayList<>();
    while (!text.isEmpty() && lines.size() < maxLines) {
      int end = 0;
      while (end < text.length()) {
        int next = text.offsetByCodePoints(end, 1);
        if (g.getFontMetrics().stringWidth(text.substring(0, next)) > width) break;
        end = next;
      }
      if (end == text.length()) {
        lines.add(text);
        break;
      }
      if (end == 0) end = text.offsetByCodePoints(0, 1);
      if (lines.size() == maxLines - 1) {
        String last = text.substring(0, end).strip();
        while (!last.isEmpty() && g.getFontMetrics().stringWidth(last + "…") > width)
          last = last.substring(0, last.offsetByCodePoints(last.length(), -1));
        lines.add(last + "…");
        break;
      }
      int space = text.lastIndexOf(' ', end);
      if (space > 0) end = space;
      lines.add(text.substring(0, end).strip());
      text = text.substring(end).strip();
    }
    for (int i = 0; i < lines.size(); i++) g.drawString(lines.get(i), x, y + i * lineHeight);
  }
}
