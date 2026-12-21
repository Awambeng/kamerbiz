package cm.kamerbiz.catalog;

import static org.assertj.core.api.Assertions.*;

import cm.kamerbiz.business.BusinessService;
import cm.kamerbiz.orders.OrderService;
import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
@Transactional
class ProductGalleryIntegrationTest {
  @Autowired BusinessService shops;
  @Autowired ProductService products;
  @Autowired OrderService storefront;
  @Autowired JdbcTemplate db;
  @Autowired jakarta.persistence.EntityManager entities;

  @Value("${app.storage.public-base-url}")
  String base;

  Jwt token() {
    return Jwt.withTokenValue("gallery-fixture")
        .header("alg", "none")
        .issuer("https://gallery.test")
        .subject(UUID.randomUUID().toString())
        .build();
  }

  String photo(UUID shop) {
    return base.replaceAll("/+$", "")
        + "/businesses/"
        + shop
        + "/products/"
        + UUID.randomUUID()
        + ".png";
  }

  @Test
  void galleryKeepsLegacyCoverReordersAndProtectsReferencedImages() {
    var owner = token();
    var shop = shops.create(owner, new BusinessService.CreateBusinessRequest("Photo fixture"));
    String first = photo(shop.id()), second = photo(shop.id()), third = photo(shop.id());
    var product =
        products.create(
            owner,
            shop.id(),
            new ProductService.ProductRequest(
                "PHOTOS", "Photo product", null, null, BigDecimal.TEN, 3, first));
    assertThat(product.imageUrls()).containsExactly(first);
    var two =
        products.setGallery(
            owner, shop.id(), product.id(), List.of(first, second, third), List.of(first));
    assertThat(two.imageUrls()).containsExactly(first, second, third);
    products.setGallery(
        owner, shop.id(), product.id(), List.of(third, first, second), two.imageUrls());
    entities.flush();
    entities.clear();
    var visible = storefront.store(shop.slug()).products().getFirst();
    assertThat(visible.imageUrl()).isEqualTo(third);
    assertThat(visible.imageUrls()).containsExactly(third, first, second);
    assertThat(products.isImageInUse(shop.id(), first)).isTrue();
    products.setGallery(
        owner, shop.id(), product.id(), List.of(third, second), visible.imageUrls());
    assertThat(products.isImageInUse(shop.id(), first)).isFalse();
    assertThat(
            db.queryForObject(
                "select count(*) from product_image_cleanup where business_id=? and image_url=?",
                Integer.class,
                shop.id(),
                first))
        .isEqualTo(1);
    var updated =
        products.update(
            owner,
            shop.id(),
            product.id(),
            new ProductService.ProductRequest(
                "PHOTOS", "Renamed", null, null, BigDecimal.TEN, 3, third));
    assertThat(updated.imageUrls()).containsExactly(third, second);
  }

  @Test
  void staleForeignDuplicateOversizedAndStaffChangesAreRejected() {
    var owner = token();
    var shop =
        shops.create(owner, new BusinessService.CreateBusinessRequest("Gallery permissions"));
    var product =
        products.create(
            owner,
            shop.id(),
            new ProductService.ProductRequest(
                "PHOTOS", "Photos", null, null, BigDecimal.TEN, 1, null));
    String image = photo(shop.id());
    products.setGallery(owner, shop.id(), product.id(), List.of(image), List.of());
    assertThatThrownBy(
            () -> products.setGallery(owner, shop.id(), product.id(), List.of(), List.of()))
        .isInstanceOf(ResponseStatusException.class)
        .hasMessageContaining("409");
    assertThatThrownBy(() ->
            products.setGallery(
                owner, shop.id(), product.id(), List.of(image, image), List.of(image)))
        .isInstanceOf(ResponseStatusException.class);
    assertThatThrownBy(() ->
            products.setGallery(
                owner, shop.id(), product.id(), List.of(photo(UUID.randomUUID())), List.of(image)))
        .isInstanceOf(ResponseStatusException.class);
    var many = java.util.stream.IntStream.range(0, 11).mapToObj(i -> photo(shop.id())).toList();
    assertThatThrownBy(
            () -> products.setGallery(owner, shop.id(), product.id(), many, List.of(image)))
        .isInstanceOf(ResponseStatusException.class);
    assertThatThrownBy(
            () -> products.setGallery(token(), shop.id(), product.id(), List.of(), List.of(image)))
        .isInstanceOf(AccessDeniedException.class);
    entities.flush();
    db.update("update business_membership set role='STAFF' where business_id=?", shop.id());
    entities.clear();
    assertThatThrownBy(
            () -> products.setGallery(owner, shop.id(), product.id(), List.of(), List.of(image)))
        .isInstanceOf(AccessDeniedException.class);
  }
}
