package cm.kamerbiz.agents;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import cm.kamerbiz.business.BusinessService;
import cm.kamerbiz.catalog.Product;
import cm.kamerbiz.catalog.ProductRepository;
import java.awt.image.BufferedImage;
import java.io.*;
import java.math.BigDecimal;
import java.util.*;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class AgentStorefrontIntegrationTest {
  @Autowired AgentStorefrontController stores;
  @Autowired AgentNetworkService agents;
  @Autowired BusinessService businesses;
  @Autowired ProductRepository products;
  @Autowired JdbcTemplate db;
  @Autowired MockMvc http;
  Jwt vendor = AgentNetworkIntegrationTest.identity();
  Jwt agent = AgentNetworkIntegrationTest.identity();
  Jwt rival = AgentNetworkIntegrationTest.identity();
  BusinessService.BusinessResponse shop;
  Product product;
  String slug = "collection-" + UUID.randomUUID();

  @BeforeEach
  void setup() {
    shop =
        businesses.create(
            vendor, new BusinessService.CreateBusinessRequest("Seller " + UUID.randomUUID()));
    product = item("Basket");
    agents.enroll(agent, new AgentNetworkService.ProfileUpdate("600000001", "Private Recipient"));
    agents.enroll(rival, new AgentNetworkService.ProfileUpdate("600000002", "Other Recipient"));
  }

  Product item(String name) {
    var p =
        products.saveAndFlush(
            new Product(
                shop.id(),
                UUID.randomUUID().toString(),
                name,
                null,
                "Goods",
                new BigDecimal("250"),
                20,
                null));
    agents.configure(
        vendor,
        shop.id(),
        p.getId(),
        new AgentNetworkService.Terms(true, "FIXED", BigDecimal.TEN, null));
    return p;
  }

  AgentStorefrontController.OwnerProfile create() {
    return stores.save(
        agent, new AgentStorefrontController.ProfileRequest("My selection", slug, "Welcome", 0));
  }

  void publish() {
    create();
    stores.select(agent, new AgentStorefrontController.Selection(List.of(product.getId()), 1));
    stores.visibility(agent, new AgentStorefrontController.Visibility(true, 2));
  }

  void code(Runnable action, int expected) {
    assertThatThrownBy(action::run)
        .isInstanceOfSatisfying(
            ResponseStatusException.class,
            e -> assertThat(e.getStatusCode().value()).isEqualTo(expected));
  }

  @Test
  void startsPrivateAndPublicationNeedsAnAvailableProduct() throws Exception {
    assertThat(stores.own(agent).exists()).isFalse();
    create();
    code(() -> stores.publicStore(slug, "", 0), 404);
    code(() -> stores.visibility(agent, new AgentStorefrontController.Visibility(true, 1)), 422);
    http.perform(get("/api/v1/public/agents/" + slug)).andExpect(status().isNotFound());
    http.perform(get("/api/v1/agent/storefront")).andExpect(status().isUnauthorized());
  }

  @Test
  void publishedCollectionIsAnonymousAndContainsNoPrivateTermsOrPayoutDetails() throws Exception {
    publish();
    http.perform(get("/api/v1/public/agents/" + slug))
        .andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", "no-store"))
        .andExpect(jsonPath("$.products[0].price").value("250.00"))
        .andExpect(jsonPath("$.products[0].businessName").value(shop.name()))
        .andExpect(jsonPath("$.products[0].referralUrl").exists())
        .andExpect(jsonPath("$.products[0].commission").doesNotExist())
        .andExpect(jsonPath("$.agentId").doesNotExist())
        .andExpect(jsonPath("$.payoutPhone").doesNotExist());
    assertThat(
            db.queryForObject(
                "select count(*) from referral_attribution where agent_id=?",
                Integer.class,
                agents.agentId(agent)))
        .isZero();
  }

  @Test
  void editsAreIsolatedAndStaleRevisionsAndRenamingAreRejected() {
    create();
    assertThat(stores.own(rival).exists()).isFalse();
    code(
        () ->
            stores.save(
                agent, new AgentStorefrontController.ProfileRequest("Changed", slug, "", 0)),
        409);
    code(
        () ->
            stores.save(
                agent,
                new AgentStorefrontController.ProfileRequest("Changed", "different-slug", "", 1)),
        409);
    code(
        () ->
            stores.select(
                rival, new AgentStorefrontController.Selection(List.of(product.getId()), 0)),
        404);
    assertThat(stores.own(agent).name()).isEqualTo("My selection");
  }

  @Test
  void selectsProductsAcrossBusinessesAndEachLinkKeepsItsSeller() {
    Jwt otherVendor = AgentNetworkIntegrationTest.identity();
    var otherShop =
        businesses.create(
            otherVendor,
            new BusinessService.CreateBusinessRequest("Other seller " + UUID.randomUUID()));
    var otherProduct =
        products.saveAndFlush(
            new Product(
                otherShop.id(), "OTHER", "Bottle", null, "Goods", new BigDecimal("500"), 4, null));
    agents.configure(
        otherVendor,
        otherShop.id(),
        otherProduct.getId(),
        new AgentNetworkService.Terms(true, "FIXED", BigDecimal.TEN, null));
    create();
    stores.select(
        agent,
        new AgentStorefrontController.Selection(List.of(otherProduct.getId(), product.getId()), 1));
    stores.visibility(agent, new AgentStorefrontController.Visibility(true, 2));
    var cards = stores.publicStore(slug, "", 0).getBody().products();
    assertThat(cards)
        .extracting(AgentStorefrontController.PublicProduct::businessName)
        .containsExactly(otherShop.name(), shop.name());
    for (int i = 0; i < cards.size(); i++) {
      String url = cards.get(i).referralUrl();
      var visit = agents.visit(url.substring(url.lastIndexOf('/') + 1), null);
      assertThat(visit.storeSlug()).isEqualTo(i == 0 ? otherShop.slug() : shop.slug());
    }
  }

  @Test
  void sharedSlugMustBeUnique() throws Exception {
    create();
    http.perform(
            put("/api/v1/agent/storefront")
                .with(jwt().jwt(rival))
                .contentType("application/json")
                .content("{\"name\":\"Other\",\"slug\":\"" + slug + "\",\"expectedRevision\":0}"))
        .andExpect(status().isConflict());
  }

  @Test
  void orderedSelectionCanRetainUnavailableItemsWithoutExposingThem() {
    publish();
    var second = item("Bottle");
    stores.select(
        agent,
        new AgentStorefrontController.Selection(List.of(second.getId(), product.getId()), 3));
    db.update("update product set stock_quantity=0 where id=?", second.getId());
    assertThat(stores.own(agent).products())
        .extracting(AgentStorefrontController.SavedProduct::eligible)
        .containsExactly(false, true);
    assertThat(stores.publicStore(slug, "", 0).getBody().products())
        .extracting(AgentStorefrontController.PublicProduct::productId)
        .containsExactly(product.getId());
    stores.select(
        agent,
        new AgentStorefrontController.Selection(List.of(product.getId(), second.getId()), 4));
    stores.select(agent, new AgentStorefrontController.Selection(List.of(), 5));
    assertThat(stores.publicStore(slug, "", 0).getBody().products()).isEmpty();
  }

  @Test
  void duplicateAndNewlyIneligibleProductsAreRejectedAtomically() {
    create();
    code(
        () ->
            stores.select(
                agent,
                new AgentStorefrontController.Selection(
                    List.of(product.getId(), product.getId()), 1)),
        400);
    db.update("update product set archived=true where id=?", product.getId());
    code(
        () ->
            stores.select(
                agent, new AgentStorefrontController.Selection(List.of(product.getId()), 1)),
        404);
    assertThat(stores.own(agent).revision()).isEqualTo(1);
    assertThat(stores.own(agent).products()).isEmpty();
  }

  @Test
  void publicationAndAgentSuspensionHidePageAndPhoto() {
    publish();
    stores.visibility(agent, new AgentStorefrontController.Visibility(false, 3));
    code(() -> stores.publicStore(slug, "", 0), 404);
    stores.visibility(agent, new AgentStorefrontController.Visibility(true, 4));
    db.update("update user_account set status='SUSPENDED' where id=?", agents.agentId(agent));
    code(() -> stores.publicStore(slug, "", 0), 404);
    code(() -> stores.publicPhoto(slug), 404);
  }

  @Test
  void suspendedSellerAndDisabledPromotionsHideProductsAndPreventNewClicks() {
    publish();
    String token = agents.link(agent, product.getId()).url();
    db.update("update user_account set status='SUSPENDED' where id=?", agents.userId(vendor));
    assertThat(stores.publicStore(slug, "", 0).getBody().products()).isEmpty();
    code(() -> agents.visit(token.substring(token.lastIndexOf('/') + 1), null), 404);
    db.update("update user_account set status='ACTIVE' where id=?", agents.userId(vendor));
    db.update("update product_promotion set enabled=false where product_id=?", product.getId());
    assertThat(stores.publicStore(slug, "", 0).getBody().products()).isEmpty();
  }

  @Test
  void searchAndPaginationPreserveSelectedOrderWithoutDuplicates() {
    create();
    List<UUID> ids = new ArrayList<>();
    for (int i = 0; i < 26; i++) ids.add(item("Item " + i).getId());
    stores.select(agent, new AgentStorefrontController.Selection(ids, 1));
    stores.visibility(agent, new AgentStorefrontController.Visibility(true, 2));
    var first = stores.publicStore(slug, "", 0).getBody();
    var last = stores.publicStore(slug, "", 1).getBody();
    assertThat(first.hasNext()).isTrue();
    assertThat(first.products())
        .extracting(AgentStorefrontController.PublicProduct::productId)
        .containsExactlyElementsOf(ids.subList(0, 24));
    assertThat(last.products())
        .extracting(AgentStorefrontController.PublicProduct::productId)
        .containsExactlyElementsOf(ids.subList(24, 26));
    assertThat(last.hasNext()).isFalse();
    assertThat(stores.publicStore(slug, "ITEM 25", 0).getBody().products()).hasSize(1);
    code(() -> stores.publicStore(slug, "", -1), 400);
    code(() -> stores.publicStore(slug, "x".repeat(161), 0), 400);
  }

  @Test
  void validatesPayloadsAtHttpBoundary() throws Exception {
    create();
    for (String body :
        List.of(
            "{\"name\":\" \",\"slug\":\"valid\",\"expectedRevision\":1}",
            "{\"name\":\"Valid\",\"slug\":\"INVALID SLUG\"}"))
      http.perform(
              put("/api/v1/agent/storefront")
                  .with(jwt().jwt(agent))
                  .contentType("application/json")
                  .content(body))
          .andExpect(status().isBadRequest());
    String ids = String.join(",", Collections.nCopies(101, "\"" + product.getId() + "\""));
    http.perform(
            put("/api/v1/agent/storefront/products")
                .with(jwt().jwt(agent))
                .contentType("application/json")
                .content("{\"productIds\":[" + ids + "],\"expectedRevision\":1}"))
        .andExpect(status().isBadRequest());
  }

  @Test
  void photosAreResizedPrivateUntilPublishedAndDeletedWithoutOrphans() throws Exception {
    create();
    var out = new ByteArrayOutputStream();
    ImageIO.write(new BufferedImage(800, 400, BufferedImage.TYPE_INT_RGB), "png", out);
    stores.upload(
        agent, 1, new MockMultipartFile("file", "photo.png", "image/png", out.toByteArray()));
    var image = ImageIO.read(new ByteArrayInputStream(stores.privatePhoto(agent).getBody()));
    assertThat(image.getWidth()).isEqualTo(512);
    assertThat(image.getHeight()).isEqualTo(256);
    code(() -> stores.publicPhoto(slug), 404);
    code(() -> stores.privatePhoto(rival), 404);
    stores.select(agent, new AgentStorefrontController.Selection(List.of(product.getId()), 2));
    stores.visibility(agent, new AgentStorefrontController.Visibility(true, 3));
    assertThat(stores.publicPhoto(slug).getBody()).isNotEmpty();
    stores.deletePhoto(agent, 4);
    code(() -> stores.publicPhoto(slug), 404);
  }

  @Test
  void malformedMismatchedAndOversizedPhotosCannotReplaceProfile() {
    create();
    for (var file :
        List.of(
            new MockMultipartFile("file", "x.svg", "image/svg+xml", "<svg/>".getBytes()),
            new MockMultipartFile("file", "x.png", "image/png", new byte[5 * 1024 * 1024 + 1])))
      code(() -> stores.upload(agent, 1, file), 400);
    assertThat(stores.own(agent).hasPhoto()).isFalse();
    assertThat(stores.own(agent).revision()).isEqualTo(1);
  }
}
