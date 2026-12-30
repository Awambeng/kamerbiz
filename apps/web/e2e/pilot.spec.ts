import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";

async function checkAccessibility(page: Page) {
  const scan = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]);
  // A modal makes the dimmed page inert; check its active controls separately.
  if (await page.getByRole("dialog").count()) scan.include('[role="dialog"]');
  const results = await scan.analyze();
  expect(
    results.violations.map((v) => ({ rule: v.id, elements: v.nodes.map((n) => n.target) })),
  ).toEqual([]);
}

async function checkIdentityLayout(page: Page, field: string, passwordOnRegistration = true) {
  const brand = page.locator("#kc-header-wrapper");
  await expect(brand).toHaveText("KamerBiz");
  await expect(brand).toHaveCSS("flex-direction", "row");
  await expect(brand).toHaveCSS("align-items", "center");
  await expect(page.locator("main .pf-v5-c-login__main-header #login-select-toggle")).toBeVisible();
  await expect(page.locator("main .pf-m-primary").first()).toHaveCSS(
    "background-color",
    "rgb(244, 119, 33)",
  );
  const input = page.locator(`input[name="${field}"]`);
  await expect(input.locator("..")).toHaveCSS("border-start-start-radius", "12px");
  const width = await page.evaluate(() => innerWidth);
  const card = (await page.locator("main").boundingBox())!;
  expect(card.width).toBeGreaterThanOrEqual(Math.min(width - 34, 420));
  const locale = (await page.locator("#login-select-toggle").boundingBox())!;
  const title = (await page.locator("#kc-page-title").boundingBox())!;
  expect(locale.x).toBeGreaterThanOrEqual(title.x + title.width);
  expect(locale.x + locale.width).toBeLessThanOrEqual(card.x + card.width);
  expect(locale.y).toBeGreaterThanOrEqual(card.y);
  expect(locale.y + locale.height).toBeLessThanOrEqual(card.y + card.height);
  expect(Math.abs(locale.y + locale.height / 2 - title.y - title.height / 2)).toBeLessThan(2);
  if (field === "firstName") {
    if (passwordOnRegistration) {
      const password = (await page.locator("#password").boundingBox())!;
      const confirmation = (await page.locator("#password-confirm").boundingBox())!;
      expect(confirmation.y).toBeGreaterThan(password.y + password.height);
    }
    await expect(page.locator(".kb-auth-footer")).toHaveCount(0);
    const signInLink = (await page.locator("#kc-register-form #kc-form-options a").boundingBox())!;
    const submit = (await page.locator("#kc-register-form .pf-m-primary").boundingBox())!;
    expect(signInLink.y).toBeGreaterThanOrEqual(submit.y + submit.height);
    expect(signInLink.y + signInLink.height).toBeLessThan(card.y + card.height);
  }
  const heading = (await page.locator("#kc-page-title").boundingBox())!;
  const fieldBox = (await input.boundingBox())!;
  expect(Math.abs(heading.x - fieldBox.x)).toBeLessThan(3);
  for (const element of [brand, page.locator("main")]) {
    const box = await element.boundingBox();
    expect(box).not.toBeNull();
    expect(Math.abs(box!.x + box!.width / 2 - width / 2)).toBeLessThan(3);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

const runId = () => randomUUID().slice(0, 8);
type CapturedMail = { ID: string; Subject: string; Text: string; HTML: string };
async function capturedMail(page: Page, email: string, subject: RegExp) {
  let id = "";
  await expect
    .poll(
      async () => {
        const result = await page.request.get(
          "http://localhost:18025/api/v1/search?query=" + encodeURIComponent("to:" + email),
        );
        expect(result.ok()).toBe(true);
        const body = await result.json();
        id =
          (body.messages ?? []).find((mail: { ID: string; Subject: string }) =>
            subject.test(mail.Subject),
          )?.ID ?? "";
        return id.length > 0;
      },
      { timeout: 20000 },
    )
    .toBe(true);
  return (await (
    await page.request.get("http://localhost:18025/api/v1/message/" + encodeURIComponent(id))
  ).json()) as CapturedMail;
}
function identityEmailLink(mail: CapturedMail) {
  const links = mail.Text.match(/https?:\/\/[^\s<>"]+/g) ?? [];
  const match = links.find((link) => {
    const url = new URL(link);
    return (
      url.origin === "http://localhost:18081" &&
      url.pathname === "/realms/kamerbiz/login-actions/action-token"
    );
  });
  expect(Boolean(match)).toBe(true);
  return match!;
}
async function finishBrokerEmailVerification(page: Page, email: string) {
  const verified = page.getByRole("button", { name: "Sign out", exact: true });
  const challenge = page.getByRole("heading", {
    name: "Verify your email for KamerBiz",
    exact: true,
  });
  await expect(verified.or(challenge)).toBeVisible();
  if (await challenge.isVisible()) {
    const mail = await capturedMail(page, email, /^Verify your KamerBiz email$/);
    await page.goto(identityEmailLink(mail));
  }
  await expect(verified).toBeVisible();
}
async function smtpFailure(page: Page, enabled: boolean) {
  const result = await page.request.put("http://localhost:18025/api/v1/chaos", {
    data: enabled ? { Sender: { ErrorCode: 451, Probability: 100 } } : {},
  });
  expect(result.ok()).toBe(true);
}
async function register(
  page: Page,
  path: string,
  role: string,
  id: string,
  verifyEmail = false,
  language: "en" | "fr" = "en",
) {
  const fr = language === "fr";
  await page.goto(path);
  if (fr) await page.getByRole("button", { name: "FR", exact: true }).click();
  await page
    .getByRole("button", {
      name:
        path === "/agent"
          ? fr
            ? "S’inscrire comme agent commercial"
            : "Register as a sales agent"
          : fr
            ? "Inscrire une entreprise"
            : "Register a business",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("heading", { name: fr ? "Créez votre compte" : "Create your account" }),
  ).toBeVisible();
  await checkIdentityLayout(page, "firstName", !verifyEmail);
  await page.locator('input[name="firstName"]').fill(role);
  await page.locator('input[name="lastName"]').fill("Pilot");
  const email = role.toLowerCase() + "-" + id + "@example.invalid";
  await page.locator('input[name="email"]').fill(email);
  const password = "Synthetic-" + randomUUID() + "9a";
  if (!verifyEmail) {
    await page.locator('input[name="password"]').fill(password);
    await page.locator('input[name="password-confirm"]').fill(password);
  }
  await page
    .locator('#kc-register-form button[type="submit"], #kc-register-form input[type="submit"]')
    .click();
  if (verifyEmail) {
    await expect(
      page.getByRole("heading", {
        name: fr ? "Vérifiez votre adresse e-mail pour KamerBiz" : "Verify your email for KamerBiz",
        exact: true,
      }),
    ).toBeVisible();
    const mail = await capturedMail(
      page,
      email,
      fr ? /^Vérifiez votre adresse e-mail KamerBiz$/ : /^Verify your KamerBiz email$/,
    );
    expect(mail.Text).toContain("KamerBiz");
    await page.goto(identityEmailLink(mail));
    await page.locator("#password-new").fill(password);
    await page.locator("#password-confirm").fill(password);
    await page.locator('button[type="submit"], input[type="submit"]').click();
  }
  await expect(
    page.getByRole("button", { name: fr ? "Se déconnecter" : "Sign out" }),
  ).toBeVisible();
  return { email, password };
}
async function setupStore(vendor: Page, business: string, name: string) {
  await vendor.getByRole("button", { name: "New business", exact: true }).click();
  const dialog = vendor.getByRole("dialog");
  await dialog.getByLabel("Business name").fill(business);
  await dialog.getByRole("button", { name: "Create business" }).click();
  await expect(vendor.getByText("Your business is ready.", { exact: true })).toBeVisible();
  await expect(vendor.getByText("0 of 4 steps complete", { exact: true })).toBeVisible();
  await vendor.getByRole("button", { name: "Products", exact: true }).click();
  await vendor.getByRole("button", { name: "Add product", exact: true }).first().click();
  const product = vendor.getByRole("dialog");
  await product.getByLabel("Product name").fill(name);
  await product.getByLabel("Category", { exact: true }).fill("Cocoa");
  await product.getByLabel("Price (FCFA)").fill("1200");
  await product.getByLabel("Quantity in stock").fill("4");
  await product.getByRole("button", { name: "Save product" }).click();
  await expect(vendor.getByRole("heading", { name })).toBeVisible();
}
async function configurePayments(vendor: Page, business: string) {
  const settings = vendor.waitForResponse(
    (r) => r.url().includes("/payment-methods") && r.request().method() === "GET",
  );
  await vendor.getByRole("button", { name: "Payments", exact: true }).click();
  expect((await settings).ok()).toBe(true);
  await vendor.getByText("Payment methods", { exact: true }).click();
  await vendor.locator("#mtn-recipient").fill(business);
  await vendor.locator("#mtn-number").fill("677000009");
  await vendor.getByRole("switch", { name: /MTN Mobile Money/ }).click();
  const saved = vendor.waitForResponse(
    (r) => r.url().includes("/payment-methods") && r.request().method() === "PUT",
  );
  await vendor.getByRole("button", { name: /Save/ }).first().click();
  expect((await saved).ok()).toBe(true);
}
test("French landing, accessible names, mobile layout and identity navigation", async ({
  page,
}) => {
  await page.goto("/");
  for (const language of ["en", "fr"]) {
    await page.getByRole("button", { name: language.toUpperCase(), exact: true }).click();
    const workspace = page.getByRole("link", {
      name: language === "fr" ? "Espace agent commercial" : "Sales agent workspace",
      exact: true,
    });
    for (const width of [320, 360, 390, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(workspace).toBeVisible();
      // Labels may wrap on narrow screens; every line must remain visible inside the panel.
      const layout = await workspace.evaluate((element) => {
        const link = element.getBoundingClientRect();
        const panel = element.closest(".landing-role-panel")!.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(element);
        const lines = Array.from(range.getClientRects()).filter((rect) => rect.width > 0);
        return {
          hasText: lines.length > 0,
          textFits: lines.every(
            (rect) =>
              rect.left >= link.left - 1 &&
              rect.right <= link.right + 1 &&
              rect.top >= link.top - 1 &&
              rect.bottom <= link.bottom + 1,
          ),
          linkFits: link.left >= panel.left && link.right <= panel.right,
        };
      });
      expect(layout, `${language} workspace link at ${width}px`).toEqual({
        hasText: true,
        textFits: true,
        linkFits: true,
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole("button", { name: "FR", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByRole("button", { name: "Inscrire une entreprise" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "S’inscrire comme agent commercial" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Inscrire une entreprise" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await checkAccessibility(page);
  await page.getByRole("button", { name: "Se connecter à KamerBiz" }).click();
  await expect(page.locator('input[name="username"]')).toBeVisible();
  await expect(page.getByRole("heading", { name: "Connexion" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");

  await checkIdentityLayout(page, "username");
  await checkAccessibility(page);
  const locale = page.locator("#login-select-toggle");
  await locale.selectOption(
    (await locale.getByRole("option", { name: /English/ }).getAttribute("value"))!,
  );
  await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
  await locale.selectOption(
    (await locale.getByRole("option", { name: /Français/ }).getAttribute("value"))!,
  );
  await expect(page.getByRole("heading", { name: "Connexion" })).toBeVisible();
  const back = page.getByRole("link", { name: "Retour à KamerBiz" });
  await expect(back).toHaveAttribute("href", "http://localhost:15173/");
  await page.locator('a[href*="reset-credentials"]').click();
  await expect(
    page.getByRole("heading", { name: "Réinitialisez votre mot de passe" }),
  ).toBeVisible();
  await expect(back).toBeVisible();
  await checkIdentityLayout(page, "username");
  await back.click();
  await page.getByRole("button", { name: "Inscrire une entreprise", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Créez votre compte" })).toBeVisible();
  await checkIdentityLayout(page, "firstName");
  await checkAccessibility(page);
  const firstName = (await page.locator("input[name=firstName]").boundingBox())!;
  const lastName = (await page.locator("input[name=lastName]").boundingBox())!;
  const register = page.locator("#kc-register-form input[type=submit]");
  expect(firstName.y).toBe(lastName.y);
  expect(firstName.x + firstName.width).toBeLessThan(lastName.x);
  await expect(register).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 320, height: 650 });
  await checkIdentityLayout(page, "firstName");
  const password = page.locator('input[name="password"]');
  await expect(password).toHaveAttribute("type", "password");
  await page.locator("#password-show-password").click();
  await expect(password).toHaveAttribute("type", "text");
});
test("vendor, independent agent and mobile guest complete an attributed sale, payout and refund", async ({
  page: vendor,
  browser,
  baseURL,
}) => {
  const id = runId(),
    name = "Pilot cocoa " + id,
    business = "Pilot store " + id;
  const agentContext = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 900 },
  });
  const customerContext = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  try {
    const agent = await agentContext.newPage(),
      guest = await customerContext.newPage();
    await register(vendor, "/", "Vendor", id);
    await setupStore(vendor, business, name);
    const returnToProducts = vendor.url();
    await vendor.getByRole("button", { name: "Overview", exact: true }).click();
    await expect(vendor.getByRole("heading", { name: "Your business at a glance" })).toBeVisible();
    for (const width of [1920, 1440, 1280, 1024]) {
      await vendor.setViewportSize({ width, height: 960 });
      await expect
        .poll(async () => (await vendor.locator("#workspace-main").boundingBox())!.width)
        .toBeGreaterThanOrEqual(width - 250);
      await expect
        .poll(() => vendor.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        .toBe(true);
    }
    await vendor.setViewportSize({ width: 1440, height: 960 });
    await checkAccessibility(vendor);
    await vendor.screenshot({
      path: test.info().outputPath("workspace-overview-desktop.png"),
      fullPage: true,
    });
    await vendor
      .getByRole("button", { name: "Switch between light and dark mode", exact: true })
      .click();
    await expect(vendor.locator("html")).toHaveClass(/dark/);
    await checkAccessibility(vendor);
    await vendor.screenshot({
      path: test.info().outputPath("workspace-overview-dark.png"),
      fullPage: true,
    });
    await vendor
      .getByRole("button", { name: "Switch between light and dark mode", exact: true })
      .click();
    await expect(vendor.locator("html")).not.toHaveClass(/dark/);
    await vendor.getByRole("button", { name: "Collapse sidebar", exact: true }).click();
    await expect.poll(async () => (await vendor.locator("aside").boundingBox())!.width).toBe(76);
    await vendor.locator("aside").getByRole("button", { name: "Products", exact: true }).click();
    await expect(vendor.getByRole("heading", { name, exact: true })).toBeVisible();
    await vendor.reload();
    await expect(vendor.getByRole("button", { name: "Expand sidebar", exact: true })).toBeVisible();
    await expect.poll(async () => (await vendor.locator("aside").boundingBox())!.width).toBe(76);
    await checkAccessibility(vendor);
    await vendor.screenshot({
      path: test.info().outputPath("workspace-catalogue-compact.png"),
      fullPage: true,
    });
    await vendor.getByRole("button", { name: "Expand sidebar", exact: true }).click();
    await vendor.setViewportSize({ width: 1280, height: 900 });

    await vendor.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(vendor.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
    await expect(
      vendor.getByRole("button", { name: "Change password", exact: true }),
    ).toBeVisible();
    await expect(
      vendor.getByRole("button", { name: "Payment methods and charges", exact: true }),
    ).toHaveCount(0);
    await expect(vendor.locator("#settings-shop")).toHaveCount(0);
    await checkAccessibility(vendor);
    await vendor.screenshot({
      path: test.info().outputPath("workspace-settings-desktop.png"),
      fullPage: true,
    });

    await expect(vendor.getByRole("button", { name: "Payments", exact: true })).toBeVisible();
    await vendor.goto(returnToProducts);
    const galleryPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4AWJSCbL9D8JMDFAAAAAA//+iu436AAAABklEQVQDACuSA2kghaXwAAAAAElFTkSuQmCC",
      "base64",
    );
    await vendor.getByRole("button", { name: "Photos", exact: true }).click();
    const photos = vendor.getByRole("dialog", { name: "Product photos" });
    await photos.getByLabel("Add photos").setInputFiles([
      { name: "front.png", mimeType: "image/png", buffer: galleryPng },
      { name: "back.png", mimeType: "image/png", buffer: galleryPng },
    ]);
    await expect(photos.getByRole("img")).toHaveCount(2);
    await photos.getByRole("button", { name: "Make cover", exact: true }).click();
    await photos.getByRole("button", { name: "Save photos", exact: true }).click();
    await expect(photos).toBeHidden();
    await vendor.reload();
    await expect(vendor.getByRole("button", { name: "Photos (2)", exact: true })).toBeVisible();

    await vendor.setViewportSize({ width: 390, height: 520 });
    await vendor.getByRole("button", { name: "Open menu", exact: true }).click();
    const drawer = vendor.getByRole("dialog", { name: "Open menu" });
    const navigation = drawer.locator("nav");
    await expect
      .poll(async () =>
        Math.abs(
          (await drawer.locator(".workspace-sidebar").boundingBox())!.width -
            (await drawer.boundingBox())!.width,
        ),
      )
      .toBeLessThanOrEqual(1);

    const closeMenu = drawer.getByRole("button", { name: "Close menu" });
    const signOut = drawer.getByRole("button", { name: "Sign out" });
    await expect(drawer).toHaveCSS("overflow-y", "hidden");
    await expect(signOut).toBeInViewport({ ratio: 1 });
    await drawer.locator(".sidebar-business > summary").click();
    await expect(signOut).toBeInViewport({ ratio: 1 });
    await drawer.locator(".sidebar-business > summary").click();
    await drawer.screenshot({ path: test.info().outputPath("workspace-mobile-navigation.png") });
    const closePosition = await closeMenu.boundingBox();
    const signOutPosition = await signOut.boundingBox();
    await navigation.hover();
    await vendor.mouse.wheel(0, 700);
    await expect.poll(() => navigation.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    expect(await closeMenu.boundingBox()).toEqual(closePosition);
    expect(await signOut.boundingBox()).toEqual(signOutPosition);
    await closeMenu.click();
    await expect(drawer).toBeHidden();
    await vendor.setViewportSize({ width: 1280, height: 520 });
    const desktopNavigation = vendor.locator("aside nav");
    await expect(desktopNavigation).toHaveCSS("scrollbar-width", "none");
    expect(
      await desktopNavigation.evaluate(
        (element) => (element as HTMLElement).offsetWidth - element.clientWidth,
      ),
    ).toBe(0);
    await desktopNavigation.getByRole("button", { name: "Notifications", exact: true }).focus();
    await expect
      .poll(() => desktopNavigation.evaluate((element) => element.scrollTop))
      .toBeGreaterThan(0);
    await vendor.setViewportSize({ width: 1280, height: 900 });
    await vendor.getByRole("button", { name: "Business profile", exact: true }).first().click();
    await vendor.getByLabel("Phone number", { exact: true }).fill("677000010");
    await vendor.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect(vendor.getByText("Your changes have been saved.")).toBeVisible();
    await configurePayments(vendor, business);
    await vendor.getByRole("button", { name: "Products", exact: true }).click();
    const productsPath = new URL(vendor.url()).pathname;
    await vendor.reload();
    await expect(vendor.getByRole("heading", { name, exact: true })).toBeVisible();
    expect(new URL(vendor.url()).pathname).toBe(productsPath);
    await expect(
      vendor.getByRole("button", { name: "Sales agent workspace", exact: true }),
    ).toHaveCount(0);
    await vendor.getByRole("button", { name: "Set agent commission", exact: true }).click();
    await expect(
      vendor.getByRole("combobox", { name: "Product", exact: true }).locator("option:checked"),
    ).toHaveText(name + " · 1 200 FCFA");
    await vendor.getByLabel("Allow agents to promote this product").check();
    await vendor.getByLabel("Commission value").fill("300");
    await vendor.getByLabel("Promotion conditions").fill("Share the current catalogue price.");
    await vendor.getByRole("button", { name: "Save terms" }).click();
    await expect(vendor.getByText("Commission terms saved.")).toBeVisible();
    await register(agent, "/agent", "Agent", id);
    await expect(
      agent.getByRole("button", { name: /Add business|New business|Administration/ }),
    ).toHaveCount(0);
    await agent.getByLabel("Payout phone number").fill("677000008");
    await agent.getByLabel("Name registered on the Mobile Money account").fill("QA Recipient");
    await agent.getByRole("button", { name: "Become a sales agent" }).click();
    await agent.goto("/");
    await expect(
      agent.getByRole("button", { name: "Sales agent workspace", exact: true }),
    ).toBeVisible();
    await agent.getByLabel("Search products or vendors").fill(name);
    await agent.getByRole("button", { name: "Filter", exact: true }).click();
    await expect(agent.getByRole("heading", { name })).toBeVisible();
    await agent.getByRole("button", { name: "Sharing kit", exact: true }).click();
    const kit = agent.getByRole("dialog");
    await expect(kit.getByLabel("Caption", { exact: true })).toHaveValue(/1 200 FCFA/);
    await expect(kit.getByRole("img", { name })).toBeVisible();
    await checkAccessibility(agent);
    const download = agent.waitForEvent("download");
    await kit.getByRole("link", { name: "Download PNG" }).click();
    const downloadedCard = await download;
    expect(downloadedCard.suggestedFilename()).toMatch(/^kamerbiz-product-.*\.png$/);
    await downloadedCard.saveAs(test.info().outputPath("sharing-card.png"));
    await agent.setViewportSize({ width: 390, height: 844 });
    await checkAccessibility(agent);
    expect(await agent.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await agent.screenshot({
      path: test.info().outputPath("sharing-kit-mobile.png"),
      fullPage: true,
    });
    await agent.setViewportSize({ width: 1280, height: 900 });
    await kit.getByRole("button", { name: "Close", exact: true }).click();
    await agent.evaluate(() => {
      (window as unknown as { referralPageMarker: string }).referralPageMarker = "same document";
    });
    for (const width of [320, 390, 768]) {
      await agent.setViewportSize({ width, height: 844 });
      const offer = agent.locator("[data-agent-offer]");
      await expect(offer).toHaveCount(1);
      expect((await offer.boundingBox())!.height).toBeLessThan(380);
      await expect
        .poll(() => agent.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        .toBe(true);
      expect(
        (await offer.getByRole("button", { name: "Create referral link" }).boundingBox())!.height,
      ).toBeGreaterThanOrEqual(44);
    }
    await agent.getByRole("button", { name: "FR", exact: true }).click();
    await agent.setViewportSize({ width: 320, height: 844 });
    await agent.getByLabel("Rechercher un produit ou un vendeur").fill(name);
    await agent.getByRole("button", { name: "Filtrer", exact: true }).click();
    await expect(agent.locator("[data-agent-offer]")).toHaveCount(1);
    await expect(
      agent.getByRole("button", { name: "Créer un lien de parrainage", exact: true }),
    ).toBeVisible();
    await expect
      .poll(() => agent.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    await checkAccessibility(agent);
    await agent.screenshot({
      path: test.info().outputPath("agent-products-french-320.png"),
      fullPage: true,
    });
    await agent.getByRole("button", { name: "EN", exact: true }).click();
    await agent.getByLabel("Search products or vendors").fill(name);
    await agent.getByRole("button", { name: "Filter", exact: true }).click();
    await expect(agent.locator("[data-agent-offer]")).toHaveCount(1);
    await agent.setViewportSize({ width: 390, height: 844 });
    await agent.screenshot({
      path: test.info().outputPath("agent-products-compact-mobile.png"),
      fullPage: true,
    });
    await checkAccessibility(agent);
    await agent.setViewportSize({ width: 1280, height: 900 });
    await agent.getByRole("button", { name: "Create referral link" }).click();
    expect(
      await agent.evaluate(
        () => (window as unknown as { referralPageMarker: string }).referralPageMarker,
      ),
    ).toBe("same document");
    const url = await agent.getByLabel("Your referral link").inputValue();
    expect(url).toContain("/api/v1/public/referrals/");
    await expect(agent.getByRole("link", { name: "WhatsApp" })).toHaveAttribute(
      "href",
      new RegExp(encodeURIComponent(url)),
    );
    await agent.getByRole("button", { name: "My promotions", exact: true }).click();
    await expect(agent.getByRole("heading", { name, exact: true })).toBeVisible();
    await expect(agent.getByLabel("Your reusable referral URL")).toHaveValue(url);
    await agentContext.grantPermissions(["clipboard-read", "clipboard-write"]);
    await agent.getByRole("button", { name: "Copy link", exact: true }).click();
    await expect(agent.getByText("Link copied", { exact: true })).toBeVisible();
    expect(await agent.evaluate(() => navigator.clipboard.readText())).toBe(url);
    await expect(agent.getByRole("link", { name: "WhatsApp", exact: true })).toHaveAttribute(
      "href",
      new RegExp(encodeURIComponent(url)),
    );
    await agent.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async () => {
            throw new DOMException("Synthetic permission denial", "NotAllowedError");
          },
        },
      });
    });
    await agent.getByRole("button", { name: "Copy link", exact: true }).click();
    await expect(
      agent.getByText("Select the referral URL and copy it to share.", { exact: true }),
    ).toBeVisible();
    await agent.getByText("Filter and sort promotions", { exact: true }).click();
    await agent.getByLabel("Search my promotions").fill("no-matching-promotion-" + id);
    await agent.getByRole("button", { name: "Apply filters", exact: true }).click();
    await expect(agent.getByText("No promotions match these filters.")).toBeVisible();
    await agent.getByRole("button", { name: "Clear filters", exact: true }).click();
    await expect(agent.getByRole("heading", { name, exact: true })).toBeVisible();
    await agent.getByLabel("Category", { exact: true }).selectOption("Cocoa");
    await agent.getByLabel("Vendor", { exact: true }).selectOption({ label: business });
    await agent.getByLabel("Availability", { exact: true }).selectOption("AVAILABLE");
    await agent.getByLabel("Sort by", { exact: true }).selectOption("clicks");
    await agent.getByRole("button", { name: "Apply filters", exact: true }).click();
    await expect(agent.getByRole("heading", { name, exact: true })).toBeVisible();
    await agent.getByText("Filter and sort promotions · Filters active", { exact: true }).click();
    for (const width of [320, 390]) {
      await agent.setViewportSize({ width, height: 844 });
      const promotion = agent.locator("[data-agent-promotion]");
      await expect(promotion).toHaveCount(1);
      // Wrapped labels and clipboard feedback can add height on narrow phones.
      // Keep the useful controls visible and optional content collapsed.
      await expect(promotion.locator("details").first()).not.toHaveAttribute("open");
      await expect(promotion.getByLabel("Your reusable referral URL")).toHaveValue(url);
      for (const label of ["Pending", "Payable", "Paid"]) {
        await expect(promotion.getByText(label, { exact: true })).toBeVisible();
      }
      const copyButton = promotion.getByRole("button", { name: "Copy link", exact: true });
      await expect(copyButton).toBeVisible();
      const copyBounds = (await copyButton.boundingBox())!;
      expect(copyBounds.height).toBeGreaterThanOrEqual(44);
      expect(copyBounds.width).toBeGreaterThanOrEqual(44);
      await expect(
        promotion.getByRole("link", { name: "View product", exact: true }),
      ).toBeVisible();
      await expect
        .poll(() => agent.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        .toBe(true);
    }
    await agent.getByRole("button", { name: "FR", exact: true }).click();
    await expect(agent.getByLabel("Votre URL de parrainage réutilisable")).toBeVisible();
    await expect
      .poll(() => agent.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    await checkAccessibility(agent);
    await agent.screenshot({
      path: test.info().outputPath("agent-promotions-french-390.png"),
      fullPage: true,
    });
    await agent.getByRole("button", { name: "EN", exact: true }).click();
    await agent.screenshot({
      path: test.info().outputPath("agent-promotions-compact-mobile.png"),
      fullPage: true,
    });
    await agent.setViewportSize({ width: 1280, height: 900 });
    await agent.getByText("Traffic and earnings details", { exact: true }).click();
    await expect(
      agent.getByText("Traffic appears after your first complete day.", { exact: true }),
    ).toBeVisible();
    await expect(
      agent.getByText("Comparison available after 14 complete days.", { exact: true }),
    ).toBeVisible();
    await checkAccessibility(agent);
    await agent.setViewportSize({ width: 390, height: 844 });
    await expect
      .poll(() => agent.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    await checkAccessibility(agent);
    await agent.screenshot({
      path: test.info().outputPath("my-promotions-mobile.png"),
      fullPage: true,
    });

    // UI-only historical traffic fixture: no invented history is persisted.
    await agent.route("**/api/v1/agent/performance?**", async (route) => {
      const response = await route.fetch();
      const rows = await response.json();
      await route.fulfill({
        response,
        json: rows.map((row: Record<string, unknown>) => ({
          ...row,
          recentClicks: 12,
          previousClicks: 8,
          trafficComparisonReady: true,
        })),
      });
    });
    await agent.route("**/api/v1/agent/performance/*/traffic", async (route) => {
      const counts = [2, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 1, 1];
      const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Douala" });
      await route.fulfill({
        json: counts.map((clicks, index) => ({
          day: dayFormat.format(new Date(Date.now() - (14 - index) * 86400000)),
          clicks,
        })),
      });
    });
    await agent.reload();
    await agent.getByText("Traffic and earnings details", { exact: true }).click();
    await expect(agent.getByText("Traffic change: +50%", { exact: true })).toBeVisible();
    await agent.getByText("View daily values", { exact: true }).click();
    await expect(
      agent.getByRole("table", { name: "Daily traffic · 14 complete days" }),
    ).toBeVisible();
    await expect
      .poll(() => agent.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    await checkAccessibility(agent);
    await agent.unroute("**/api/v1/agent/performance?**");
    await agent.unroute("**/api/v1/agent/performance/*/traffic");
    await agent.setViewportSize({ width: 1280, height: 900 });
    await agent.getByRole("button", { name: "My storefront", exact: true }).click();
    await agent.getByRole("button", { name: "Create my storefront", exact: true }).click();
    let storefrontDialog = agent.getByRole("dialog");
    await storefrontDialog
      .getByLabel("Storefront name", { exact: true })
      .fill("Curated by Pilot " + id);
    await storefrontDialog.getByLabel("Link address", { exact: true }).fill("pilot-" + id);
    await storefrontDialog
      .getByLabel("Introduction (optional)", { exact: true })
      .fill("Find something for your home.");
    await storefrontDialog
      .getByRole("button", { name: "Save storefront details", exact: true })
      .click();
    await expect(agent.getByText("Draft", { exact: true })).toBeVisible();
    const collection = await agent.getByLabel("Your storefront link", { exact: true }).inputValue();
    await guest.goto(collection);
    await expect(
      guest.getByRole("heading", { name: "Storefront unavailable", exact: true }),
    ).toBeVisible();
    await agent.getByRole("button", { name: "Add products", exact: true }).click();
    storefrontDialog = agent.getByRole("dialog");
    await storefrontDialog.getByLabel("Find products or businesses", { exact: true }).fill(name);
    await storefrontDialog.getByRole("button", { name: "Search", exact: true }).click();
    await storefrontDialog.getByRole("button", { name: "Add " + name, exact: true }).click();
    await expect(
      storefrontDialog.getByRole("button", { name: "Add " + name, exact: true }),
    ).toBeDisabled();
    await storefrontDialog.getByRole("button", { name: "Done", exact: true }).click();
    await agent.getByText("Photo (optional)", { exact: true }).click();
    await agent.getByLabel("Storefront photo", { exact: true }).setInputFiles({
      name: "agent.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4AWJSCbL9D8JMDFAAAAAA//+iu436AAAABklEQVQDACuSA2kghaXwAAAAAElFTkSuQmCC",
        "base64",
      ),
    });
    await expect(agent.getByRole("button", { name: "Remove photo", exact: true })).toBeVisible();
    await agent.getByRole("button", { name: "Publish storefront", exact: true }).click();
    await expect(agent.getByText("Published", { exact: true })).toBeVisible();
    await agent.reload();
    await expect(
      agent.getByRole("table", { name: "Selected products", exact: true }),
    ).toContainText(name);
    await checkAccessibility(agent);
    await guest.goto(collection);
    await expect(
      guest.getByRole("heading", { name: "Curated by Pilot " + id, exact: true }),
    ).toBeVisible();
    await expect(guest.getByText("Sold by " + business, { exact: true })).toBeVisible();
    await checkAccessibility(guest);
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await guest.screenshot({
      path: test.info().outputPath("agent-storefront-mobile.png"),
      fullPage: true,
    });
    await guest.getByRole("button", { name: "FR", exact: true }).click();
    await expect(guest.getByText("Vendu par " + business, { exact: true })).toBeVisible();
    await guest.getByRole("button", { name: "EN", exact: true }).click();
    await guest.getByRole("link", { name: "View product · " + name, exact: true }).click();
    await expect(guest).toHaveURL(/\/store\/[^/]+\/p\//);
    await expect(guest.getByRole("heading", { name, exact: true })).toBeVisible();
    await checkAccessibility(guest);
    const gallery = guest.getByRole("region", { name: "Product photos", exact: true });
    await expect(
      gallery.getByRole("button", { name: "View photo 1", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await gallery.getByRole("button", { name: "Next photo" }).click();
    await expect(
      gallery.getByRole("button", { name: "View photo 2", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await gallery.getByRole("button", { name: "View photo 1", exact: true }).click();
    await expect(
      gallery.getByRole("button", { name: "View photo 1", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await guest.getByRole("button", { name: "Buy now" }).click();
    await guest.getByLabel("Your name").fill("Guest Pilot");
    await guest.getByLabel("Phone number").fill("677000007");
    await guest.getByText("Pickup", { exact: true }).first().click();
    await guest.getByRole("button", { name: "Continue to payment" }).click();
    await expect(guest.getByRole("link", { name: "Open WhatsApp" })).toHaveCount(0);
    await expect(guest.getByRole("button", { name: "Download receipt", exact: true })).toHaveCount(
      0,
    );
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4AWJSCbL9D8JMDFAAAAAA//+iu436AAAABklEQVQDACuSA2kghaXwAAAAAElFTkSuQmCC",
      "base64",
    );
    await guest
      .getByLabel(/Payment screenshot/)
      .setInputFiles({ name: "synthetic-receipt.png", mimeType: "image/png", buffer: png });
    await guest.getByRole("button", { name: "Submit payment for review" }).click();
    await expect(guest.getByRole("heading", { name: "Payment under review" })).toBeVisible();
    const receiptDownload = guest.waitForEvent("download");
    await guest.getByRole("button", { name: "Download receipt", exact: true }).click();
    const receiptFile = await receiptDownload;
    expect(receiptFile.suggestedFilename()).toMatch(/\.pdf$/);
    const receiptBytes = await readFile((await receiptFile.path())!);
    expect(receiptBytes.subarray(0, 5).toString()).toBe("%PDF-");
    const draft = receiptBytes.toString("latin1");
    const sharedUrl = draft.match(/\/URI \((https?:[^)]+\/order-status\/[a-z0-9-]+)\)/i)![1];
    expect(new URL(sharedUrl).pathname).toMatch(/^\/order-status\//);
    const statusPage = await guest.context().newPage();
    await statusPage.goto(sharedUrl);
    await expect(statusPage.getByText(/Payment submitted/)).toBeVisible();
    await expect(statusPage.getByRole("button", { name: "Cancel unpaid checkout" })).toHaveCount(0);

    await expect(
      guest.getByRole("button", { name: "Download receipt", exact: true }),
    ).toBeVisible();
    await expect(guest.getByRole("link", { name: "Open WhatsApp" })).toHaveCount(0);
    await guest.getByRole("link", { name: "Track your order" }).click();
    await expect(guest.getByText("KB-", { exact: false }).first()).toBeVisible();
    await expect(
      guest.getByRole("button", { name: "Download receipt", exact: true }),
    ).toBeVisible();
    await expect(guest.getByRole("link", { name: "Back to store", exact: true })).toHaveAttribute(
      "href",
      /\/store\//,
    );
    await agent.getByRole("button", { name: "My activity" }).click();
    await expect(
      agent
        .getByRole("table", { name: "Commissions", exact: true })
        .locator("span")
        .filter({ hasText: /^Pending$/ }),
    ).toBeVisible();
    await vendor.getByRole("button", { name: "Notifications", exact: true }).click();
    const paymentNotice = vendor.getByRole("article", { name: "Payment submitted", exact: true });
    await paymentNotice.getByRole("link", { name: "Open record" }).click();
    await expect(vendor).toHaveURL(/workspace\/payments\?business=.+&focus=.+/);
    await expect(vendor.getByRole("link", { name: "Show full list" })).toBeVisible();
    await expect(vendor.getByRole("button", { name: "Payments", exact: true })).toHaveAttribute(
      "aria-description",
      "1",
    );
    await vendor
      .getByRole("table", { name: "Payment proofs" })
      .getByRole("button", { name: /^KB-/ })
      .click();
    await vendor.getByRole("button", { name: "View receipt" }).click();
    await expect(vendor.getByRole("dialog", { name: "View receipt" }).locator("img")).toBeVisible();
    await vendor.keyboard.press("Escape");
    await vendor.getByRole("button", { name: "Reject payment", exact: true }).click();
    await expect(vendor.getByRole("button", { name: "Confirm payment", exact: true })).toHaveCount(
      0,
    );
    await expect(
      vendor.getByRole("button", { name: "Confirm rejection", exact: true }),
    ).toBeDisabled();
    await vendor.getByRole("button", { name: "Cancel rejection", exact: true }).click();
    await vendor.getByRole("button", { name: "Confirm payment" }).click();
    await vendor.getByRole("link", { name: "Show full list" }).click();
    const paidOrder = (await vendor
      .getByRole("table", { name: "Payment proofs" })
      .getByRole("button", { name: /^KB-/ })
      .first()
      .textContent())!
      .split("·")[0]
      .trim();
    await vendor.getByLabel("Find a payment").fill(paidOrder);
    await vendor.getByRole("button", { name: "Search", exact: true }).click();
    await expect(vendor.getByRole("table", { name: "Payment proofs" })).toContainText(paidOrder);
    await vendor.getByRole("combobox", { name: "Status", exact: true }).selectOption("REJECTED");
    await expect(vendor.getByText("No payments match these filters.")).toBeVisible();

    await expect(vendor.getByRole("button", { name: "Payments", exact: true })).not.toHaveAttribute(
      "aria-description",
      "1",
    );
    await vendor.getByRole("button", { name: "Notifications", exact: true }).click();
    await expect(
      vendor.getByRole("button", { name: "Notifications", exact: true }),
    ).not.toHaveAttribute("aria-description", /[1-9]/);
    await expect(paymentNotice.getByRole("link", { name: "Open record" })).toBeVisible();
    await expect(paymentNotice.getByRole("button", { name: "Mark as read" })).toHaveCount(0);
    await expect(vendor.getByRole("button", { name: "Mark all as read" })).toBeDisabled();
    await expect(
      vendor.getByRole("article", { name: "Order · Accepted", exact: true }),
    ).toHaveCount(0);
    await vendor.getByRole("button", { name: "Orders", exact: true }).click();
    await vendor.reload();
    await vendor
      .getByRole("table", { name: "Orders" })
      .getByRole("button", { name: /^KB-/ })
      .click();
    const sellerShare = new URL(
      (await vendor.getByRole("link", { name: "Open WhatsApp" }).getAttribute("href"))!,
    );
    expect(sellerShare.hostname).toBe("wa.me");
    expect(sellerShare.pathname).toBe("/237677000007");
    expect(sellerShare.searchParams.get("text")).toContain("1 × " + name);
    expect(sellerShare.searchParams.get("text")).toContain(sharedUrl);
    await statusPage.reload();
    await expect(statusPage.getByText("Payment verified")).toBeVisible();
    await statusPage.close();
    await vendor.getByLabel("Fulfilment status").selectOption("READY_FOR_PICKUP");
    await expect(vendor.getByLabel("Fulfilment status")).toHaveValue("READY_FOR_PICKUP");
    await vendor.getByLabel("Fulfilment status").selectOption("COMPLETED");
    await expect(vendor.getByRole("dialog").getByText("Completed", { exact: true })).toBeVisible();
    await vendor.keyboard.press("Escape");
    await guest.reload();
    await guest.getByRole("button", { name: "FR", exact: true }).click();
    await expect(guest.getByText("Terminée", { exact: true }).first()).toBeVisible();
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await agent.reload();
    await expect(agent.getByRole("button", { name: "My activity", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await agent
      .getByRole("table", { name: "Commissions", exact: true })
      .getByRole("button", { name: /^KB-/ })
      .click();
    await agent.setViewportSize({ width: 390, height: 844 });
    await expect
      .poll(() => agent.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    await agent.getByRole("button", { name: "Contact business about payment" }).click();
    await expect(agent.getByRole("link", { name: "Call business" })).toHaveAttribute(
      "href",
      "tel:677000010",
    );
    await agent.setViewportSize({ width: 1280, height: 900 });
    await vendor.getByRole("button", { name: "Overview", exact: true }).click();
    await expect(vendor.getByText("3 of 4 steps complete", { exact: true })).toBeVisible();
    await vendor.getByRole("button", { name: "Customers", exact: true }).click();
    await vendor.getByRole("button", { name: /Guest Pilot.*purchase/ }).click();
    await expect(vendor.getByRole("dialog").getByText("No active consent")).toBeVisible();
    await expect(vendor.getByRole("dialog").getByText("1 × " + name)).toBeVisible();
    await vendor.keyboard.press("Escape");
    await vendor.getByRole("button", { name: "Overview", exact: true }).click();
    await vendor.getByLabel("Sales period").selectOption("DAY");
    await vendor.reload();
    await expect(vendor.getByLabel("Sales period")).toHaveValue("DAY");
    for (const kind of ["summary", "orders"]) {
      const downloading = vendor.waitForEvent("download");
      await vendor.getByRole("button", { name: "Download " + kind + " CSV" }).click();
      const file = await downloading;
      expect(file.suggestedFilename()).toMatch(new RegExp("^kamerbiz-" + kind + "-day-"));
      expect(await file.failure()).toBeNull();
    }
    await expect(vendor.getByText("Net verified revenue").locator("..")).toContainText(
      "1 200 FCFA",
    );
    await vendor.getByLabel("Date within period").fill("2020-01-01");
    await vendor.reload();
    await expect(vendor.getByLabel("Date within period")).toHaveValue("2020-01-01");
    await expect(vendor.getByText("Net verified revenue").locator("..")).toContainText("0 FCFA");
    await vendor.getByRole("button", { name: "Agent commissions", exact: true }).click();
    await expect(vendor.getByRole("heading", { name: "Balances by agent" })).toBeVisible();
    await vendor.getByRole("button", { name: "FR", exact: true }).click();
    await vendor.setViewportSize({ width: 390, height: 844 });
    await expect(vendor.getByRole("table", { name: "Commissions", exact: true })).toBeVisible();
    expect(await vendor.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await checkAccessibility(vendor);
    await vendor.screenshot({
      path: test.info().outputPath("commissions-fr-mobile.png"),
      fullPage: true,
    });
    await vendor.setViewportSize({ width: 1280, height: 900 });
    await vendor.getByRole("button", { name: "EN", exact: true }).click();
    await vendor.getByRole("button", { name: "Record a batch payout (1)" }).click();
    await expect(vendor.getByText(/QA Recipient/)).toBeVisible();
    await vendor.setViewportSize({ width: 390, height: 844 });
    await vendor.screenshot({ path: test.info().outputPath("payout-mobile.png"), fullPage: true });
    expect(
      await vendor.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        viewport: innerWidth,
        overflowing: [...document.querySelectorAll("main *")]
          .filter((element) => element.getBoundingClientRect().right > innerWidth)
          .map((element) => element.tagName + "." + element.className)
          .slice(0, 8),
      })),
    ).toMatchObject({ width: 390, viewport: 390 });
    await checkAccessibility(vendor);
    await vendor.setViewportSize({ width: 1280, height: 900 });

    await expect(vendor.getByRole("link", { name: "Dial *126#", exact: true })).toHaveAttribute(
      "href",
      "tel:*126%23",
    );
    const proofInput = vendor.getByLabel("Payment screenshot (up to 2 MB)");
    await proofInput.setInputFiles({
      name: "oversized.png",
      mimeType: "image/png",
      buffer: Buffer.alloc(2097153),
    });
    await expect(
      vendor.getByText("Choose a JPEG, PNG or WebP image up to 2 MB.", { exact: true }),
    ).toBeVisible();
    await expect(vendor.getByRole("button", { name: "Save record", exact: true })).toBeDisabled();
    await proofInput.setInputFiles({
      name: "spoofed.png",
      mimeType: "image/png",
      buffer: Buffer.from("<html><script>window.proofExecuted=true</script></html>"),
    });
    await expect(
      vendor.getByText("Choose a JPEG, PNG or WebP image up to 2 MB.", { exact: true }),
    ).toBeVisible();
    await expect(vendor.getByRole("button", { name: "Save record", exact: true })).toBeDisabled();
    expect(
      await vendor.evaluate(() => (window as unknown as { proofExecuted?: boolean }).proofExecuted),
    ).toBeUndefined();
    await proofInput.setInputFiles({
      name: "corrupt.png",
      mimeType: "image/png",
      buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0]),
    });
    await expect(
      vendor.getByText("Choose a JPEG, PNG or WebP image up to 2 MB.", { exact: true }),
    ).toBeVisible();
    await expect(vendor.getByRole("button", { name: "Save record", exact: true })).toBeDisabled();
    await proofInput.setInputFiles({
      name: "payout.png",
      mimeType: "image/png",
      buffer: galleryPng,
    });
    await expect(
      vendor.getByRole("img", { name: "Payment proof preview", exact: true }),
    ).toBeVisible();
    await vendor.getByLabel("Payment date").fill(new Date().toISOString().slice(0, 10));
    await vendor.getByRole("button", { name: "Save record" }).click();
    await expect(
      vendor
        .getByRole("table", { name: "Commissions", exact: true })
        .locator("span")
        .filter({ hasText: /^Paid$/ }),
    ).toBeVisible();
    await agent.getByRole("button", { name: "Notifications", exact: true }).click();
    await agent.getByRole("button", { name: /^Unread/ }).click();
    const payoutNotice = agent.getByRole("article", { name: "Payout recorded", exact: true });
    await payoutNotice.getByRole("link", { name: "Open record" }).click();
    await expect(agent).toHaveURL(/tab=activity&ledger=payouts&focus=.+/);
    await agent.getByRole("button", { name: "View payment proof", exact: true }).click();
    await expect(
      agent.getByRole("dialog", { name: "Payout proof" }).getByRole("img"),
    ).toBeVisible();
    await agent.keyboard.press("Escape");
    await agent.getByRole("button", { name: "Confirm receipt", exact: true }).click();
    await agent.getByLabel("I received the full amount shown.").check();
    await agent.getByRole("button", { name: "Save response", exact: true }).click();
    await expect(agent.getByText("Receipt confirmed", { exact: true }).first()).toBeVisible();

    const focusedPayout = new URL(agent.url()).searchParams.get("focus")!;
    await expect(
      agent.getByRole("button", { name: focusedPayout.slice(0, 8), exact: true }),
    ).toBeVisible();
    await vendor.getByRole("button", { name: "Orders", exact: true }).click();
    await vendor.getByLabel("Find an order").fill("677000007");
    await vendor.getByRole("button", { name: "Search", exact: true }).click();
    await vendor.getByRole("combobox", { name: "Status", exact: true }).selectOption("COMPLETED");
    await vendor
      .getByRole("table", { name: "Orders" })
      .getByRole("button", { name: /^KB-/ })
      .click();
    await vendor.getByRole("button", { name: "Refunds and returns" }).click();
    await vendor.getByLabel("Amount refunded (FCFA)").fill("1200");
    await vendor.getByLabel("Units returned to inventory").fill("1");
    await vendor.getByLabel("Refund or return reference").fill("RETURN-" + id);
    await vendor.getByLabel("Reason", { exact: true }).fill("Synthetic customer return");
    await vendor.getByRole("button", { name: "Record refund or return" }).click();
    await expect(vendor.getByText("Refunded amount · 1 200 FCFA")).toBeVisible();
    await vendor.keyboard.press("Escape");
    await agent.getByRole("link", { name: "Show full ledger" }).click();
    await expect(
      agent
        .getByRole("table", { name: "Commissions", exact: true })
        .locator("span")
        .filter({ hasText: /^Reversed$/ }),
    ).toBeVisible();
    await vendor.getByRole("button", { name: "Agent commissions", exact: true }).click();
    await vendor
      .getByRole("table", { name: "Commissions", exact: true })
      .getByRole("button", { name: /^KB-/ })
      .click();
    await vendor.getByRole("button", { name: "Report a discrepancy", exact: true }).click();
    await vendor.getByLabel("Reason for dispute").fill("Reconcile synthetic returned sale payout");
    await vendor.getByRole("button", { name: "Save record", exact: true }).click();
    await expect(
      vendor
        .getByRole("table", { name: "Commissions", exact: true })
        .locator("span")
        .filter({ hasText: /^Disputed$/ }),
    ).toBeVisible();
    await vendor.getByRole("button", { name: "Notifications", exact: true }).click();
    await expect(
      vendor.getByRole("article", { name: "Commission · Disputed", exact: true }),
    ).toHaveCount(0);
    await vendor.getByRole("button", { name: "Agent commissions", exact: true }).click();
    await expect(
      vendor
        .getByRole("table", { name: "Commissions", exact: true })
        .locator("span")
        .filter({ hasText: /^Disputed$/ }),
    ).toBeVisible();
    await agent.reload();
    await agent.getByRole("button", { name: "Notifications", exact: true }).click();
    await agent
      .getByRole("article", { name: "Commission · Disputed", exact: true })
      .getByRole("link", { name: "Open record" })
      .click();
    await expect(agent).toHaveURL(/tab=activity&focus=.+/);
    await expect(
      agent
        .getByRole("table", { name: "Commissions", exact: true })
        .locator("span")
        .filter({ hasText: /^Disputed$/ }),
    ).toBeVisible();
    await vendor
      .getByRole("table", { name: "Commissions", exact: true })
      .getByRole("button", { name: /^KB-/ })
      .click();
    const vendorResolution = vendor.getByRole("region", { name: "Resolve together" });
    await vendorResolution
      .getByLabel("Resolution note")
      .fill("Agreed after discussing the returned sale");
    await vendorResolution.getByRole("button", { name: "Propose resolution", exact: true }).click();
    await expect(vendorResolution.getByText("Waiting for the other party.")).toBeVisible();
    await expect(vendorResolution.getByRole("button", { name: "Accept resolution" })).toHaveCount(
      0,
    );
    await agent.setViewportSize({ width: 390, height: 844 });
    await agent.reload();
    const agentResolution = agent.getByRole("region", { name: "Resolve together" });
    await expect(agentResolution).toContainText("Agreed after discussing the returned sale");
    expect(await agent.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await agent.screenshot({
      path: test.info().outputPath("dispute-resolution-mobile.png"),
      fullPage: true,
    });
    await agentResolution.getByRole("button", { name: "Accept resolution", exact: true }).click();
    await expect(
      agent
        .getByRole("table", { name: "Commissions", exact: true })
        .getByText("Reversed", { exact: true })
        .first(),
    ).toBeVisible();
    await expect(agent.getByText("Payout recorded", { exact: true })).toBeVisible();
    await agent.getByText("Resolution history", { exact: true }).click();
    await expect(agentResolution).toContainText("Accepted");
  } finally {
    await agentContext.close();
    await customerContext.close();
  }
});
test("administrator moderates a product, suspends a synthetic vendor and restores access", async ({
  page: admin,
  browser,
  baseURL,
}) => {
  const id = runId(),
    product = "Moderated coffee " + id;
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 900 },
    reducedMotion: "reduce",
  });
  try {
    const vendor = await context.newPage();
    await register(vendor, "/", "ModeratorFixture", id);
    await setupStore(vendor, "Coffee store " + id, product);
    const email = process.env.E2E_ADMIN_EMAIL,
      password = process.env.E2E_ADMIN_PASSWORD;
    if (!email || !password)
      throw new Error("The isolated admin fixture is required. Use infra/test/run-browser.sh.");
    await admin.goto("/");
    await admin.getByRole("button", { name: "Sign in to KamerBiz" }).click();
    await admin.locator("input[name=username]").fill(email);
    await admin.locator("input[name=password]").fill(password);
    await admin.getByRole("button", { name: /sign in/i }).click();
    await admin.getByRole("button", { name: "Administration", exact: true }).click();
    await expect(
      admin.getByRole("heading", { name: "Vendor-verified order value", exact: true }),
    ).toBeVisible();
    await expect(
      admin.getByRole("heading", { name: "Agent-attributed orders", exact: true }),
    ).toBeVisible();
    await expect(
      admin.getByRole("heading", { name: "Disputed commissions", exact: true }),
    ).toBeVisible();
    const productCard = admin.getByRole("heading", { name: product, exact: true }).locator("..");
    await productCard.getByRole("button", { name: "Hide product" }).click();
    await productCard.getByLabel("Reason", { exact: true }).fill("Synthetic moderation review");
    await productCard.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(productCard.getByText("Hidden", { exact: true })).toBeVisible();
    const store = await context.newPage();
    await store.goto("/store/coffee-store-" + id);
    await expect(store.getByText("This store has no products yet")).toBeVisible();
    await productCard.getByRole("button", { name: "Restore product" }).click();
    await productCard.getByLabel("Reason", { exact: true }).fill("Synthetic review complete");
    await productCard.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(productCard.getByText("Visible", { exact: true })).toBeVisible();
    await store.reload();
    await expect(store.getByText(product, { exact: true }).first()).toBeVisible();
    const account = admin
      .getByText("moderatorfixture-" + id + "@example.invalid", { exact: false })
      .locator("..");
    await account.getByRole("button", { name: "Suspend account" }).click();
    await account.getByLabel("Reason for this action").fill("Synthetic suspension");
    await account.getByRole("button", { name: "Confirm change" }).click();
    await expect(account.getByRole("button", { name: "Reactivate account" })).toBeVisible();
    await vendor.getByRole("button", { name: "Notifications", exact: true }).click();
    await expect(
      vendor.getByRole("alert").filter({ hasText: "Your account does not have permission" }),
    ).toBeVisible();
    await account.getByRole("button", { name: "Reactivate account" }).click();
    await account.getByLabel("Reason for this action").fill("Synthetic reactivation");
    await account.getByRole("button", { name: "Confirm change" }).click();
    await expect(account.getByRole("button", { name: "Suspend account" })).toBeVisible();
    await vendor.getByRole("button", { name: "Refresh" }).click();
    await expect(vendor.getByText("No notifications on this page.")).toBeVisible();
  } finally {
    await context.close();
  }
});
test("guest reservation retries, simultaneous stock reservations and cancellation preserve inventory", async ({
  page: vendor,
  request,
}) => {
  const id = runId(),
    business = "Stock counter " + id,
    slug = "stock-counter-" + id,
    name = "Counter basket " + id;
  await register(vendor, "/", "Stock", id);
  await setupStore(vendor, business, name);
  await configurePayments(vendor, business);
  const base = "/api/v1/public/stores/" + slug;
  const store = await (await request.get(base)).json();
  const methods = await (await request.get(base + "/payment-methods")).json();
  const product = store.products.find((p: { name: string }) => p.name === name);
  expect(product.stockQuantity).toBe(4);
  const makeReservation = () => ({
    customerName: "Synthetic stock customer",
    phone: "677000006",
    fulfilmentMethod: "PICKUP",
    items: [{ productId: product.id, quantity: 4 }],
    paymentMethodId: methods[0].id,
    expectedTotal: "4800.00",
    checkoutToken: randomBytes(32).toString("hex"),
  });
  const reserve = (data: ReturnType<typeof makeReservation>) =>
    request.post(base + "/orders", { data });
  const invalid = makeReservation();
  invalid.items[0].quantity = 0;
  expect((await reserve(invalid)).status()).toBe(400);
  const orders = [makeReservation(), makeReservation()];
  const outcomes = await Promise.all(orders.map(reserve));
  expect(outcomes.map((r) => r.status()).sort()).toEqual([201, 409]);
  const winner = outcomes.findIndex((r) => r.status() === 201);
  const first = await outcomes[winner].json(),
    replay = await reserve(orders[winner]);
  expect(replay.status()).toBe(201);
  const second = await replay.json();
  expect(second.reference).toBe(first.reference);
  expect(second.trackingUrl).toBe(first.trackingUrl);
  const updated = await (await request.get(base)).json();
  expect(updated.products.some((p: { id: string }) => p.id === product.id)).toBe(false);
  expect(
    (
      await request.post("/api/v1/public/orders/track/" + orders[winner].checkoutToken + "/cancel")
    ).ok(),
  ).toBe(true);
  const restored = await (await request.get(base)).json();
  expect(restored.products.find((p: { id: string }) => p.id === product.id).stockQuantity).toBe(4);
});

test("owner invites a manager, grants reporting and removes access", async ({
  page: owner,
  browser,
  baseURL,
}) => {
  const id = runId(),
    context = await browser.newContext({ baseURL });
  try {
    const manager = await context.newPage();
    await register(owner, "/", "TeamOwner", id);
    await setupStore(owner, "Shop team " + id, "Team product " + id);
    // Older accounts can retain an agent flag alongside their shop membership.
    await owner.route("**/api/v1/account", async (route) => {
      const response = await route.fetch();
      await route.fulfill({ json: { ...(await response.json()), agent: true } });
    });
    await owner.goto("/");
    await expect(owner.getByRole("button", { name: "Customers", exact: true })).toBeVisible();
    await expect(owner.getByRole("button", { name: "Team", exact: true })).toBeVisible();
    await owner.unroute("**/api/v1/account");
    await owner.getByRole("button", { name: "WhatsApp", exact: true }).click();
    await expect(owner.getByRole("heading", { name: "Setup required" })).toBeVisible();
    await expect(owner.getByText("Scheduled and sent messages will appear here.")).toBeVisible();
    let waConnected = true,
      waOrders = false,
      waFollow = false;
    await owner.route("**/api/v1/businesses/*/whatsapp", async (route) => {
      if (route.request().method() === "PATCH") {
        const body = route.request().postDataJSON();
        waOrders = body.orders;
        waFollow = body.followUps;
        await route.fulfill({ status: 204 });
        return;
      }
      if (route.request().method() === "DELETE") {
        waConnected = false;
        await route.fulfill({ status: 204 });
        return;
      }
      await route.fulfill({
        json: {
          available: true,
          connection: waConnected
            ? {
                display_phone: "+237677000123",
                orders_enabled: waOrders,
                follow_enabled: waFollow,
                order_template: "orders",
                follow_template: "follow",
                language: "en",
                order_preview: "Your order with {{1}}: {{2}}. {{3}}. {{4}}. {{5}}",
                follow_preview: "Hi {{1}}, from {{2}}. Reply STOP to unsubscribe.",
              }
            : null,
        },
      });
    });
    await owner.getByRole("button", { name: "Refresh", exact: true }).last().click();
    const orderSwitch = owner.getByRole("checkbox", { name: /Order confirmation/ });
    const followSwitch = owner.getByRole("checkbox", { name: /Customer follow-up/ });
    await orderSwitch.click();
    await expect(orderSwitch).toBeChecked();
    await followSwitch.click();
    await expect(followSwitch).toBeChecked();
    await owner.getByText("Message previews", { exact: true }).click();
    await expect(
      owner.getByText("Your order with Shop team " + id + ":", { exact: false }),
    ).toBeVisible();
    await owner.setViewportSize({ width: 390, height: 844 });
    await expect
      .poll(() => owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    await owner.setViewportSize({ width: 1280, height: 900 });
    owner.once("dialog", (dialog) => dialog.accept());
    await owner.getByRole("button", { name: "Disconnect", exact: true }).click();
    await expect(owner.getByRole("button", { name: "Set up connection" })).toBeVisible();
    await owner.unroute("**/api/v1/businesses/*/whatsapp");
    await owner.getByRole("button", { name: "Team", exact: true }).click();
    await owner.getByRole("button", { name: "Invite a teammate", exact: true }).click();
    await owner.getByLabel("Email address").fill(process.env.E2E_ADMIN_EMAIL!);
    await owner.getByRole("combobox", { name: "Role", exact: true }).selectOption("MANAGER");
    await owner.getByRole("button", { name: "Create invitation" }).click();
    await owner.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (value: string) => {
            Object.assign(window, { copiedInvitation: value });
          },
        },
      }),
    );
    await owner.getByRole("button", { name: "Copy invitation link", exact: true }).click();
    await expect(owner.getByRole("button", { name: "Link copied", exact: true })).toBeVisible();
    expect(
      await owner.evaluate(
        () => (window as unknown as { copiedInvitation: string }).copiedInvitation,
      ),
    ).toBe(await owner.getByLabel("Share this invitation link (7 days)").inputValue());
    await manager.goto(await owner.getByLabel("Share this invitation link (7 days)").inputValue());
    await manager.getByRole("button", { name: "Sign in", exact: true }).click();
    await manager.locator("input[name=username]").fill(process.env.E2E_ADMIN_EMAIL!);
    await manager.locator("input[name=password]").fill(process.env.E2E_ADMIN_PASSWORD!);
    await manager.getByRole("button", { name: /sign in/i }).click();
    await manager.getByRole("button", { name: "Accept invitation" }).click();
    await expect(manager.getByRole("heading", { name: "Sales report" })).toBeVisible();
    await expect(manager.getByText("Your first sale", { exact: true })).toHaveCount(0);
    await expect(manager.getByRole("button", { name: "Download orders CSV" })).toHaveCount(0);
    await manager.getByRole("button", { name: "Orders", exact: true }).click();
    await expect(manager.getByRole("button", { name: "Record a sale", exact: true })).toBeVisible();
    await manager.getByRole("button", { name: "Overview", exact: true }).click();
    await expect(
      manager.getByRole("button", { name: "Agent commissions", exact: true }),
    ).toHaveCount(0);
    await owner.reload();
    await owner.getByRole("button", { name: "Edit access" }).click();
    await owner.getByLabel("Export sales").check();
    await owner.getByRole("button", { name: "Save access" }).click();
    await expect(owner.getByRole("button", { name: "Edit access" })).toBeVisible();
    await manager.reload();
    await expect(manager.getByRole("button", { name: "Download orders CSV" })).toBeVisible();
    owner.once("dialog", (d) => d.accept());
    await owner.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(owner.getByRole("button", { name: "Remove", exact: true })).toHaveCount(0);
    await manager.reload();
    await expect(manager.getByRole("heading", { name: "Sales report" })).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("owner setup checklist follows saved settings, survives refresh and handles errors", async ({
  page,
  context,
}) => {
  const id = runId();
  await register(page, "/", "SetupOwner", id);
  await setupStore(page, "Setup shop " + id, "Setup product " + id);
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  await expect(page.getByText("1 of 4 steps complete", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add your shop details", exact: true }).click();
  await page.getByLabel("City", { exact: true }).fill("Douala");
  await page.getByLabel("Phone number", { exact: true }).fill("677000009");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByText("Your changes have been saved.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  await expect(page.getByText("2 of 4 steps complete", { exact: true })).toBeVisible();
  await configurePayments(page, "Setup shop " + id);
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  await expect(page.getByText("3 of 4 steps complete", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("3 of 4 steps complete", { exact: true })).toBeVisible();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy store link", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Link copied." })).toBeVisible();
  const storeUrl = await page
    .getByRole("link", { name: "View store", exact: true })
    .last()
    .getAttribute("href");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    new URL(storeUrl!, page.url()).href,
  );
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error("denied");
        },
      },
    });
  });
  await page.getByRole("button", { name: "Copy store link", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Copy this link:" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.screenshot({ path: test.info().outputPath("setup-mobile.png"), fullPage: true });
  await checkAccessibility(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.route("**/api/v1/businesses/*/setup", (route) => route.fulfill({ status: 503 }));
  await page.getByRole("button", { name: "Refresh checklist", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Could not complete the request." }),
  ).toBeVisible();
  await page.unroute("**/api/v1/businesses/*/setup");
  await page.getByRole("button", { name: "Refresh checklist", exact: true }).click();
  await expect(page.getByText("3 of 4 steps complete", { exact: true })).toBeVisible();
  await page.route("**/api/v1/businesses/*/setup", (route) =>
    route.fulfill({
      json: { profileReady: true, productReady: true, paymentReady: true, saleCompleted: true },
    }),
  );
  await page.reload();
  await expect(page.getByText("4 of 4 steps complete", { exact: true })).toBeVisible();
  const summary = page.locator("summary").filter({ hasText: "Your first sale" });
  await expect(summary.locator("..")).not.toHaveAttribute("open");
  await summary.click();
  await expect(page.getByRole("button", { name: "Copy store link", exact: true })).toBeVisible();
  await page.unroute("**/api/v1/businesses/*/setup");
  await page.reload();
  await page.getByRole("button", { name: "FR", exact: true }).click();
  await expect(page.getByText("3 sur 4 étapes terminées", { exact: true })).toBeVisible();
});

test("physical sale previews agent earnings, recovers a lost response and supports refunds and Mobile Money", async ({
  page: owner,
  browser,
  baseURL,
}) => {
  const id = runId(),
    name = "Counter cocoa " + id;
  const agentContext = await browser.newContext({ baseURL });
  try {
    const agent = await agentContext.newPage();
    await register(owner, "/", "CounterOwner", id);
    await setupStore(owner, "Counter shop " + id, name);
    await owner.getByRole("button", { name: "Set agent commission", exact: true }).click();
    await owner.getByLabel("Allow agents to promote this product").check();
    await owner.getByLabel("Commission value").fill("120");
    await owner.getByLabel("Promotion conditions").fill("Shop handover completed.");
    await owner.getByRole("button", { name: "Save terms" }).click();
    await expect(owner.getByText("Commission terms saved.")).toBeVisible();
    await register(agent, "/agent", "CounterAgent", id);
    await agent.getByLabel("Payout phone number").fill("677000008");
    await agent.getByLabel("Name registered on the Mobile Money account").fill("Counter recipient");
    await agent.getByRole("button", { name: "Become a sales agent" }).click();
    const code = await agent.getByLabel("Your agent code", { exact: true }).inputValue();
    expect(code).toMatch(/^[A-Z]{1,8}-[0-9]{6}$/);
    await owner.getByRole("button", { name: "Orders", exact: true }).click();
    await owner.getByRole("button", { name: "Record a sale", exact: true }).click();
    let dialog = owner.getByRole("dialog");
    await dialog.getByRole("button", { name: "Add " + name, exact: true }).click();
    await dialog.getByLabel("Quantity for " + name, { exact: true }).fill("2");
    await dialog.getByLabel("Agent code (optional)").fill(code);
    await dialog.getByRole("button", { name: "Review sale", exact: true }).click();
    await expect(dialog.getByText("Agent commission: 240 FCFA", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Shop handover completed.", { exact: false })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Record sale", exact: true })).toBeDisabled();
    await checkAccessibility(owner);
    await dialog.getByLabel("Payment received and items handed over").check();
    let originalRequest: unknown;
    await owner.route("**/api/v1/businesses/*/shop-sales", async (route) => {
      originalRequest = route.request().postDataJSON();
      const response = await route.fetch();
      expect(response.status()).toBe(201);
      await route.abort("failed");
    });
    await dialog.getByRole("button", { name: "Record sale", exact: true }).click();
    await expect(
      dialog.getByRole("button", { name: "Retry recording", exact: true }),
    ).toBeVisible();
    await owner.unroute("**/api/v1/businesses/*/shop-sales");
    await owner.reload();
    await owner.getByRole("button", { name: "Record a sale", exact: true }).click();
    dialog = owner.getByRole("dialog");
    const replaying = owner.waitForRequest(
      (r) => /\/shop-sales$/.test(r.url()) && r.method() === "POST",
    );
    await dialog.getByRole("button", { name: "Retry recording", exact: true }).click();
    expect((await replaying).postDataJSON()).toEqual(originalRequest);
    await expect(owner.getByText("Sale recorded.", { exact: true })).toBeVisible();
    await expect(owner).toHaveURL(/focus=/);
    await expect(
      owner.getByRole("table", { name: "Orders", exact: true }).locator("tbody tr"),
    ).toHaveCount(1);
    await owner
      .getByRole("table", { name: "Orders", exact: true })
      .getByRole("button", { name: /^KB-/ })
      .click();
    dialog = owner.getByRole("dialog");
    await expect(dialog.getByText("Shop sale", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Payment: Cash", { exact: true })).toBeVisible();
    await expect(
      dialog.getByText("Recorded by: CounterOwner Pilot", { exact: true }),
    ).toBeVisible();
    await owner.getByRole("button", { name: "Refunds and returns", exact: true }).click();
    await owner.getByLabel("Amount refunded (FCFA)").fill("1200");
    await owner.getByLabel("Units returned to inventory").fill("1");
    await owner.getByLabel("Refund or return reference").fill("COUNTER-RETURN-" + id);
    await owner.getByLabel("Reason", { exact: true }).fill("Customer returned one item.");
    await owner.getByRole("button", { name: "Record refund or return", exact: true }).click();
    await expect(owner.getByText("Refunded amount · 1 200 FCFA")).toBeVisible();
    await owner.keyboard.press("Escape");
    await expect(owner.getByRole("dialog")).toHaveCount(0);
    await checkAccessibility(owner);
    await agent.getByRole("button", { name: "My activity", exact: true }).click();
    await expect(agent.getByRole("table", { name: "Commissions", exact: true })).toContainText(
      "120 FCFA",
    );
    const businessId = new URL(owner.url()).searchParams.get("business")!;
    await owner.getByRole("button", { name: "FR", exact: true }).click();
    await owner.setViewportSize({ width: 390, height: 844 });
    await owner.getByRole("button", { name: "Enregistrer une vente", exact: true }).click();
    dialog = owner.getByRole("dialog");
    await dialog.getByRole("button", { name: "Ajouter " + name, exact: true }).click();
    await dialog.getByLabel("Moyen de paiement", { exact: true }).selectOption("MTN_MOMO");
    await dialog
      .getByLabel("Référence de transaction", { exact: true })
      .fill("COUNTER-TX-" + id + "-" + "R".repeat(100));
    await dialog.getByText("Client et note (facultatif)", { exact: true }).click();
    await dialog.getByLabel("Nom du client", { exact: true }).fill("Counter customer " + id);
    await dialog.getByLabel("Téléphone du client", { exact: true }).fill("677000009");
    await expect
      .poll(() => owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    await owner.screenshot({
      path: test.info().outputPath("shop-sale-mobile.png"),
      fullPage: true,
    });
    await checkAccessibility(owner);
    await dialog.getByRole("button", { name: "Vérifier la vente", exact: true }).click();
    await expect
      .poll(() => owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    await owner.screenshot({
      path: test.info().outputPath("shop-sale-review-mobile.png"),
      fullPage: true,
    });
    await checkAccessibility(owner);
    await dialog.getByLabel("Paiement reçu et articles remis au client").check();
    await dialog.getByRole("button", { name: "Enregistrer la vente", exact: true }).click();
    await expect(owner.getByText("Vente enregistrée.", { exact: true })).toBeVisible();
    await expect(owner.getByRole("table")).toContainText("Counter customer " + id);
    await owner.setViewportSize({ width: 1280, height: 900 });
    await owner.getByRole("button", { name: "EN", exact: true }).click();
    await owner.goto("/workspace/customers?business=" + businessId);
    await expect(owner.getByRole("button", { name: /Counter customer/ })).toBeVisible();
    await owner.goto("/workspace/overview?business=" + businessId);
    await expect(owner.getByText("Net verified revenue").locator("..")).toContainText("2 400 FCFA");
    const downloading = owner.waitForEvent("download");
    await owner.getByRole("button", { name: "Download orders CSV", exact: true }).click();
    const downloaded = await downloading;
    const stream = await downloaded.createReadStream();
    const chunks = [];
    for await (const chunk of stream!) chunks.push(chunk);
    const csv = Buffer.concat(chunks).toString("utf8");
    expect(csv).toContain("Sales channel");
    expect(csv.match(/,"?Shop"?,/g) ?? []).toHaveLength(2);
  } finally {
    await agentContext.close();
  }
});

test("settlement schedules and agent receipt responses preserve separate financial and receipt states", async ({
  page: owner,
  browser,
  baseURL,
}) => {
  const id = runId(),
    name = "Settlement cocoa " + id;
  const context = await browser.newContext({ baseURL });
  try {
    const agent = await context.newPage();
    await register(owner, "/", "SettlementOwner", id);
    await setupStore(owner, "Settlement shop " + id, name);
    await owner.getByRole("button", { name: "Set agent commission", exact: true }).click();
    await owner.getByLabel("Allow agents to promote this product").check();
    await owner.getByLabel("Commission value").fill("300");
    await owner.getByRole("button", { name: "Save terms", exact: true }).click();
    await expect(owner.getByText("Commission terms saved.")).toBeVisible();
    await owner.getByText("Payment schedule", { exact: true }).click();
    await owner.getByRole("combobox", { name: "Frequency", exact: true }).selectOption("WEEKLY");
    await owner.getByRole("combobox", { name: "Payment weekday", exact: true }).selectOption("5");
    await owner.getByRole("button", { name: "Save schedule", exact: true }).click();
    await expect(owner.getByText("Payment schedule saved.", { exact: true })).toBeVisible();
    await owner.getByRole("combobox", { name: "Frequency", exact: true }).selectOption("DAILY");
    await owner.getByRole("button", { name: "Save schedule", exact: true }).click();
    await expect(owner.getByText("Payment schedule saved.", { exact: true })).toBeVisible();
    await register(agent, "/agent", "SettlementAgent", id);
    await agent.getByLabel("Payout phone number").fill("677000008");
    await agent
      .getByLabel("Name registered on the Mobile Money account")
      .fill("Settlement recipient");
    await agent.getByRole("button", { name: "Become a sales agent", exact: true }).click();
    const code = await agent.getByLabel("Your agent code", { exact: true }).inputValue();
    await owner.getByRole("button", { name: "Orders", exact: true }).click();
    await owner.getByRole("button", { name: "Record a sale", exact: true }).click();
    let dialog = owner.getByRole("dialog");
    await dialog.getByRole("button", { name: "Add " + name, exact: true }).click();
    await dialog.getByLabel("Agent code (optional)").fill(code);
    await dialog.getByRole("button", { name: "Review sale", exact: true }).click();
    await dialog.getByLabel("Payment received and items handed over").check();
    await dialog.getByRole("button", { name: "Record sale", exact: true }).click();
    await expect(owner.getByText("Sale recorded.", { exact: true })).toBeVisible();
    await owner.getByRole("button", { name: "Agent commissions", exact: true }).click();
    await expect(
      owner.getByRole("table", { name: "Balances by agent", exact: true }),
    ).toContainText("Due:");
    await agent.getByRole("button", { name: "My activity", exact: true }).click();
    const balances = agent.getByRole("table", { name: "Payments by business", exact: true });
    await expect(balances).toContainText("Daily");
    await expect(balances).toContainText("300 FCFA");
    await checkAccessibility(agent);
    const ownerLedger = owner.url();
    const agentLedger = agent.url();
    await owner.getByRole("button", { name: "Notifications", exact: true }).click();
    await expect
      .poll(
        async () => {
          await owner.reload();
          await expect(
            owner.getByRole("heading", { name: "Notifications", exact: true }),
          ).toBeVisible();
          return owner
            .getByRole("article", { name: "Commission payment reminder", exact: true })
            .count();
        },
        { timeout: 20000 },
      )
      .toBe(1);
    await owner.getByRole("button", { name: "Settings", exact: true }).click();
    await owner.getByText("Reminders and summaries", { exact: true }).click();
    const reminders = owner.getByRole("switch", {
      name: "Commission payment reminders",
      exact: true,
    });
    await expect(reminders).toHaveAttribute("aria-checked", "true");
    await reminders.click();
    await expect(reminders).toHaveAttribute("aria-checked", "false");
    await owner.reload();
    await owner.getByText("Reminders and summaries", { exact: true }).click();
    await expect(reminders).toHaveAttribute("aria-checked", "false");
    await reminders.click();
    await expect(reminders).toHaveAttribute("aria-checked", "true");
    await checkAccessibility(owner);
    await agent.getByRole("button", { name: "Notifications", exact: true }).click();
    await expect
      .poll(
        async () => {
          await agent.reload();
          await expect(
            agent.getByRole("heading", { name: "Notifications", exact: true }),
          ).toBeVisible();
          return agent
            .getByRole("article", { name: "Commission payment reminder", exact: true })
            .count();
        },
        { timeout: 20000 },
      )
      .toBe(1);
    await agent.getByRole("button", { name: "Settings", exact: true }).click();
    await agent.getByText("Reminders and summaries", { exact: true }).click();
    await expect(
      agent.getByRole("switch", { name: "Weekly business summaries", exact: true }),
    ).toHaveCount(0);
    await owner.getByRole("button", { name: "Overview", exact: true }).click();
    await owner.getByText("Your week in review", { exact: true }).click();
    await expect(owner.getByText("Needs attention now", { exact: true })).toBeVisible();
    await owner.getByRole("button", { name: "Previous summary week" }).click();
    await expect(owner.getByRole("button", { name: "Latest week", exact: true })).toBeVisible();
    await owner.reload();
    await expect(owner.getByText("Needs attention now", { exact: true })).toBeVisible();
    await checkAccessibility(owner);
    await owner.goto(ownerLedger);
    await agent.goto(agentLedger);
    await owner.getByRole("button", { name: "Record a batch payout (1)", exact: true }).click();
    await owner.getByRole("combobox", { name: "Payment method", exact: true }).selectOption("CASH");
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Douala",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const today = ["year", "month", "day"]
      .map((type) => parts.find((part) => part.type === type)!.value)
      .join("-");
    await owner.getByLabel("Payment date", { exact: true }).fill(today);
    const payoutResponse = owner.waitForResponse(
      (response) =>
        response.url().endsWith("/payouts") &&
        response.request().method() === "POST" &&
        response.ok(),
    );
    await owner.getByRole("button", { name: "Save record", exact: true }).click();
    const payoutLabel = ((await (await payoutResponse).json()) as { id: string }).id.slice(0, 8);
    await expect(owner.getByRole("table", { name: "Commissions", exact: true })).toContainText(
      "Paid",
    );
    await owner.getByRole("button", { name: "Payout history", exact: true }).click();
    await expect(owner.getByText("Awaiting agent confirmation", { exact: true })).toBeVisible();
    await owner.getByRole("button", { name: payoutLabel, exact: true }).click();
    const historyProof = owner.getByLabel("Attach payment proof (up to 2 MB)");
    await historyProof.setInputFiles({
      name: "spoofed.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" onload="window.proofExecuted=true"/>',
      ),
    });
    await expect(
      owner.getByText("Choose a JPEG, PNG or WebP image up to 2 MB.", { exact: true }),
    ).toBeVisible();
    await expect(owner.getByRole("button", { name: "Save proof", exact: true })).toBeDisabled();
    await historyProof.setInputFiles({
      name: "proof.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4AWJSCbL9D8JMDFAAAAAA//+iu436AAAABklEQVQDACuSA2kghaXwAAAAAElFTkSuQmCC",
        "base64",
      ),
    });
    await expect(
      owner.getByRole("img", { name: "Payment proof preview", exact: true }),
    ).toBeVisible();
    await owner.getByRole("button", { name: "Save proof", exact: true }).click();
    await expect(
      owner.getByRole("button", { name: "View payment proof", exact: true }),
    ).toBeVisible();
    expect(
      await owner.evaluate(() => (window as unknown as { proofExecuted?: boolean }).proofExecuted),
    ).toBeUndefined();
    await agent.getByRole("button", { name: "Payout history", exact: true }).click();
    await agent.getByRole("button", { name: payoutLabel, exact: true }).click();
    await agent.getByRole("button", { name: "Confirm receipt", exact: true }).click();
    await agent.getByLabel("I received the full amount shown.").check();
    let originalResponse: unknown;
    await agent.route("**/api/v1/agent/payouts/*/response", async (route) => {
      originalResponse = route.request().postDataJSON();
      expect((await route.fetch()).status()).toBe(204);
      await route.abort("failed");
    });
    await agent.getByRole("button", { name: "Save response", exact: true }).click();
    await expect(agent.getByRole("alert")).toContainText("Connection interrupted.");
    await agent.unroute("**/api/v1/agent/payouts/*/response");
    const retrying = agent.waitForRequest(
      (request) => /\/response$/.test(request.url()) && request.method() === "POST",
    );
    await agent.getByRole("button", { name: "Save response", exact: true }).click();
    expect((await retrying).postDataJSON()).toEqual(originalResponse);
    await expect(agent.getByText("Receipt confirmed", { exact: true })).toBeVisible();
    await owner.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(owner.getByText("Receipt confirmed", { exact: true })).toBeVisible();
    await owner.getByRole("button", { name: "Notifications", exact: true }).click();
    await owner
      .getByRole("article", { name: "Agent confirmed receipt", exact: true })
      .getByRole("link", { name: "Open record", exact: true })
      .click();
    await expect(owner).toHaveURL(/ledger=payouts&focus=/);
    await expect(owner.getByRole("button", { name: payoutLabel, exact: true })).toBeVisible();
    await expect(owner.getByRole("button", { name: "Confirm receipt", exact: true })).toHaveCount(
      0,
    );
    await agent.getByRole("button", { name: "Report a payout problem", exact: true }).click();
    await agent
      .getByLabel("Describe the payout problem", { exact: true })
      .fill("The transfer did not arrive in full.");
    await agent.getByRole("button", { name: "Save response", exact: true }).click();
    await expect(agent.getByText("Receipt disputed", { exact: true })).toBeVisible();
    await agent.getByRole("button", { name: "Confirm receipt", exact: true }).click();
    await expect(
      agent.getByText("Confirmation does not close commission disputes.", { exact: true }),
    ).toBeVisible();
    await agent.getByLabel("I received the full amount shown.").check();
    await agent.getByRole("button", { name: "Save response", exact: true }).click();
    await expect(agent.getByText("Receipt confirmed", { exact: true })).toBeVisible();
    await agent.getByRole("button", { name: "Commissions", exact: true }).click();
    await expect(agent.getByRole("table", { name: "Commissions", exact: true })).toContainText(
      "Disputed",
    );
    await owner.reload();
    await owner.getByRole("button", { name: "Response history", exact: true }).click();
    await expect(
      owner.getByText("The transfer did not arrive in full.", { exact: true }),
    ).toBeVisible();
    await owner.setViewportSize({ width: 390, height: 844 });
    await expect
      .poll(() => owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    await owner.screenshot({
      path: test.info().outputPath("receipt-history-mobile.png"),
      fullPage: true,
    });
    await checkAccessibility(owner);
    await owner.setViewportSize({ width: 1280, height: 900 });
    await owner.getByRole("link", { name: "Show full ledger", exact: true }).click();
    await owner.getByRole("button", { name: "FR", exact: true }).click();
    await owner.getByText("Calendrier des versements", { exact: true }).click();
    await owner.getByRole("combobox", { name: "Fréquence", exact: true }).selectOption("MONTHLY");
    await owner.getByLabel("Jour du mois", { exact: true }).fill("31");
    await owner.getByRole("button", { name: "Enregistrer le calendrier", exact: true }).click();
    await expect(owner.getByText("Calendrier enregistré.", { exact: true })).toBeVisible();
  } finally {
    await context.close();
  }
});

// The isolated fixture exercises Keycloak brokering; it does not contact Google.
function googleFixture(action: "enable" | "disable") {
  execFileSync("bash", ["../../infra/test/google-fixture.sh", action], { stdio: "pipe" });
}
async function chooseGoogle(page: Page, email: string) {
  await page.locator("#social-google").click();
  await expect(page.getByRole("heading", { name: "Test identity provider" })).toBeVisible();
  await page.getByLabel("Test email").fill(email);
  await page.getByRole("button", { name: "Continue with test identity" }).click();
}
test("Google broker signup preserves business and agent onboarding and protects existing account linking", async ({
  page,
  browser,
  baseURL,
}) => {
  googleFixture("enable");
  const id = runId();
  const agentContext = await browser.newContext({ baseURL });
  try {
    await page.goto("/");
    await page.getByRole("button", { name: "Register a business", exact: true }).click();
    await expect(page.locator("#social-google")).toBeVisible();
    await checkAccessibility(page);
    await chooseGoogle(page, "google-owner-" + id + "@example.invalid");
    await expect(page.getByRole("button", { name: "Sign out", exact: true })).toBeVisible();
    await setupStore(page, "Google shop " + id, "Google cocoa " + id);
    const agent = await agentContext.newPage();
    await agent.goto("/agent");
    await agent.getByRole("button", { name: "Register as a sales agent", exact: true }).click();
    await chooseGoogle(agent, "google-agent-" + id + "@example.invalid");
    await expect(agent.getByLabel("Payout phone number")).toBeVisible();
    await expect(agent.getByRole("button", { name: /Add business|New business/ })).toHaveCount(0);
    await agent.getByLabel("Payout phone number").fill("677000008");
    await agent.getByLabel("Name registered on the Mobile Money account").fill("Google Pilot");
    await agent.getByRole("button", { name: "Become a sales agent", exact: true }).click();
    await expect(agent.getByRole("button", { name: "My storefront", exact: true })).toBeVisible();
    await agent.getByRole("button", { name: "Sign out", exact: true }).click();
    const existing = await register(agent, "/agent", "LinkAgent", id);
    await agent.getByRole("button", { name: "Sign out", exact: true }).click();
    await agent.goto("/agent");
    await agent.getByRole("button", { name: "Sign in to KamerBiz", exact: true }).click();
    await chooseGoogle(agent, existing.email);
    // An email match cannot authenticate or merge before confirmation and proof.
    await expect(agent.locator("#linkAccount")).toBeVisible();
    await expect(agent.getByRole("button", { name: "Sign out", exact: true })).toHaveCount(0);
    await agent.locator("#linkAccount").click();
    await agent.getByRole("link", { name: "Try Another Way", exact: true }).click();
    await agent.getByRole("button", { name: /password/i }).click();
    await expect(agent.locator('input[name="password"]')).toBeVisible();
    const username = agent.locator('input[name="username"]');
    if (await username.isEditable()) await username.fill(existing.email);
    await agent.locator('input[name="password"]').fill("Wrong-password-123!");
    await agent.locator('button[type="submit"],input[type="submit"]').first().click();
    await expect(agent.locator('input[name="password"]')).toBeVisible();
    await agent.locator('input[name="password"]').fill(existing.password);
    await agent.locator('button[type="submit"],input[type="submit"]').first().click();
    await finishBrokerEmailVerification(agent, existing.email);
    await agent.getByRole("button", { name: "Sign out", exact: true }).click();
    const emailLinked = await register(agent, "/agent", "EmailLinkAgent", id);
    await agent.getByRole("button", { name: "Sign out", exact: true }).click();
    await agent.goto("/agent");
    await agent.getByRole("button", { name: "Sign in to KamerBiz", exact: true }).click();
    await chooseGoogle(agent, emailLinked.email);
    await agent.locator("#linkAccount").click();
    await expect(agent.getByRole("button", { name: "Sign out", exact: true })).toHaveCount(0);
    const linking = await capturedMail(agent, emailLinked.email, /Google/);
    await agent.goto(identityEmailLink(linking));
    await finishBrokerEmailVerification(agent, emailLinked.email);
    await agent.getByRole("button", { name: "Sign out", exact: true }).click();
    await agent.goto("/agent");
    await agent.getByRole("button", { name: "Sign in to KamerBiz", exact: true }).click();
    await agent.locator("#social-google").click();
    await agent.getByRole("button", { name: "Cancel test login", exact: true }).click();
    await expect(agent.locator("#social-google")).toBeVisible();
  } finally {
    await agentContext.close();
    googleFixture("disable");
  }
});

test("owner submits fictional ID and shop evidence, administrator reviews it and owner can withdraw", async ({
  page: owner,
  browser,
  baseURL,
}) => {
  const id = runId();
  const context = await browser.newContext({ baseURL });
  try {
    await register(owner, "/", "VerifyOwner", id);
    await setupStore(owner, "Verification shop " + id, "Verification cocoa " + id);
    await owner.getByRole("button", { name: "Business profile", exact: true }).first().click();
    await owner.getByLabel("Phone number", { exact: true }).fill("677000009");
    await owner.getByLabel("Street address", { exact: true }).fill("Fictional street");
    await owner.getByLabel("City", { exact: true }).fill("Douala");
    await owner.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect(owner.getByText("Your changes have been saved.", { exact: true })).toBeVisible();
    await owner.getByRole("button", { name: "Verify my shop", exact: true }).click();
    await owner
      .getByLabel("Full name on your ID", { exact: true })
      .fill("Fictional Verification Owner");
    const fake = {
      name: "fictional-id.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4AWJSCbL9D8JMDFAAAAAA//+iu436AAAABklEQVQDACuSA2kghaXwAAAAAElFTkSuQmCC",
        "base64",
      ),
    };
    for (const label of ["ID card — front", "ID card — back", "Proof of shop ownership"])
      await owner.getByLabel(label, { exact: true }).setInputFiles(fake);
    await owner
      .getByLabel("I have read the notice and agree to the review of these documents.", {
        exact: true,
      })
      .check();
    await owner.getByLabel("I confirm these documents are fictional.", { exact: true }).check();
    await owner.setViewportSize({ width: 390, height: 844 });
    await checkAccessibility(owner);
    await owner.getByRole("button", { name: "Submit for review", exact: true }).click();
    await expect(owner.getByText("Pending review · test", { exact: true })).toBeVisible();
    await owner.reload();
    await expect(owner.getByText("Pending review · test", { exact: true })).toBeVisible();
    const admin = await context.newPage();
    await admin.goto("/");
    await admin.getByRole("button", { name: "Sign in to KamerBiz", exact: true }).click();
    await admin.locator('input[name="username"]').fill(process.env.E2E_ADMIN_EMAIL!);
    await admin.locator('input[name="password"]').fill(process.env.E2E_ADMIN_PASSWORD!);
    await admin.getByRole("button", { name: "Sign In", exact: true }).click();
    await admin.getByRole("button", { name: "Administration", exact: true }).click();
    await admin
      .getByRole("table", { name: "Verification applications", exact: true })
      .getByRole("button", { name: "Verification shop " + id, exact: true })
      .click();
    const dialog = admin.getByRole("dialog", { name: "Review application", exact: true });
    await expect(dialog).toContainText("Fictional Verification Owner");
    await expect(dialog).toContainText("Fictional street");
    for (const label of ["ID card — front", "ID card — back", "Proof of shop ownership"]) {
      await dialog.getByRole("button", { name: label, exact: true }).click();
      const preview = admin.getByRole("dialog", { name: label, exact: true });
      await expect(preview.getByRole("img")).toBeVisible();
      await admin.keyboard.press("Escape");
    }
    await dialog
      .getByLabel("I reviewed both sides of the ID and the name matches.", { exact: true })
      .check();
    await dialog
      .getByLabel("I reviewed the evidence connecting the owner to the shop.", { exact: true })
      .check();
    await dialog
      .getByLabel("Reason shared with the owner", { exact: true })
      .fill("Fictional documents reviewed for test only.");
    await checkAccessibility(admin);
    await dialog.getByRole("button", { name: "Save review decision", exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await owner.reload();
    await expect(owner.getByText("Verified · test", { exact: true })).toBeVisible();
    await owner.setViewportSize({ width: 1280, height: 900 });
    await owner.getByRole("button", { name: "FR", exact: true }).click();
    await owner.setViewportSize({ width: 390, height: 844 });
    await expect(owner.getByText("Vérifiée · test", { exact: true })).toBeVisible();
    await checkAccessibility(owner);
    expect(await owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await owner.screenshot({
      path: test.info().outputPath("owner-verification-mobile.png"),
      fullPage: true,
    });
    await owner.setViewportSize({ width: 1280, height: 900 });
    await owner.getByRole("button", { name: "EN", exact: true }).click();
    await owner.setViewportSize({ width: 390, height: 844 });
    await owner
      .getByRole("button", { name: "Withdraw verification and delete documents", exact: true })
      .click();
    await owner.getByRole("button", { name: "Confirm withdrawal", exact: true }).click();
    await expect(owner.getByText("Verification withdrawn · test", { exact: true })).toBeVisible();
    await owner.getByRole("button", { name: "Submit updated documents", exact: true }).click();
    await owner
      .getByLabel("Full name on your ID", { exact: true })
      .fill("Fictional Verification Owner");
    for (const label of ["ID card — front", "ID card — back", "Proof of shop ownership"])
      await owner.getByLabel(label, { exact: true }).setInputFiles(fake);
    await owner
      .getByLabel("I have read the notice and agree to the review of these documents.", {
        exact: true,
      })
      .check();
    await owner.getByLabel("I confirm these documents are fictional.", { exact: true }).check();
    await owner.getByRole("button", { name: "Submit for review", exact: true }).click();
    await expect(owner.getByText("Pending review · test", { exact: true })).toBeVisible();
  } finally {
    await context.close();
  }
});

test("verified signup, password recovery and email delivery survive SMTP failure", async ({
  page: owner,
  browser,
  baseURL,
}) => {
  test.setTimeout(240000);
  const id = runId(),
    product = "Email cocoa " + id;
  const adminContext = await browser.newContext({ baseURL });
  const teammateContext = await browser.newContext({ baseURL });
  const rejectedContext = await browser.newContext({ baseURL });
  try {
    execFileSync("bash", ["../../infra/test/email-fixture.sh", "verify"], { stdio: "pipe" });
    const account = await register(owner, "/", "MailOwner", id, true, "fr");
    await owner.getByRole("button", { name: "EN", exact: true }).click();
    await setupStore(owner, "Email shop " + id, product);
    await owner.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(
      owner.getByRole("button", { name: "Sign in to KamerBiz", exact: true }),
    ).toBeVisible();
    await owner.getByRole("button", { name: "FR", exact: true }).click();
    await owner.getByRole("button", { name: "Se connecter à KamerBiz", exact: true }).click();
    await owner.locator('a[href*="reset-credentials"]').click();
    await owner.locator('input[name="username"]').fill(account.email);
    await owner.locator('button[type="submit"], input[type="submit"]').click();
    const reset = await capturedMail(
      owner,
      account.email,
      /Réinitialisez votre mot de passe KamerBiz/,
    );
    const resetUrl = identityEmailLink(reset);
    await owner.goto(resetUrl);
    const password = "Recovered-" + randomUUID() + "9a";
    await owner.locator("#password-new").fill(password);
    await owner.locator("#password-confirm").fill(password);
    await owner.locator('button[type="submit"], input[type="submit"]').click();
    await expect(
      owner.getByRole("button", { name: /Sign out|Se déconnecter/, exact: true }),
    ).toBeVisible();
    const rejected = await rejectedContext.newPage();
    await rejected.goto(resetUrl);
    await expect(rejected.locator("#password-new")).toHaveCount(0);
    await rejected.goto("/");
    await rejected.getByRole("button", { name: "Sign in to KamerBiz", exact: true }).click();
    await rejected.locator('input[name="username"]').fill(account.email);
    await rejected.locator('input[name="password"]').fill(account.password);
    await rejected.getByRole("button", { name: "Sign In", exact: true }).click();
    await expect(rejected.locator('input[name="username"]')).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await rejected.locator('input[name="password"]').fill(password);
    await rejected.getByRole("button", { name: "Sign In", exact: true }).click();
    await expect(rejected.getByRole("button", { name: "Sign out", exact: true })).toBeVisible();
    await rejectedContext.clearCookies();
    execFileSync("bash", ["../../infra/test/email-fixture.sh", "expire"], { stdio: "pipe" });
    await rejected.goto("/");
    await rejected.getByRole("button", { name: "Sign in to KamerBiz", exact: true }).click();
    await rejected.locator('a[href*="reset-credentials"]').click();
    await rejected.locator('input[name="username"]').fill(account.email);
    await rejected.locator('button[type="submit"], input[type="submit"]').click();
    const expiredReset = await capturedMail(
      rejected,
      account.email,
      /^Réinitialisez votre mot de passe KamerBiz$/,
    );
    // The isolated fixture issues a one-second action token; let its real expiry pass.
    const expiredAfter = Date.now() + 2000;
    await expect
      .poll(() => Date.now() > expiredAfter, { intervals: [500], timeout: 5000 })
      .toBe(true);
    await rejected.goto(identityEmailLink(expiredReset));
    await expect(rejected.locator("#password-new")).toHaveCount(0);
    await expect(rejected.locator("main")).toContainText(
      /expired|expiré|no longer valid|plus valide/i,
    );
    execFileSync("bash", ["../../infra/test/email-fixture.sh", "verify"], { stdio: "pipe" });
    await owner.goto("/");
    await owner.getByRole("button", { name: "EN", exact: true }).click();
    const teammate = await teammateContext.newPage();
    const member = await register(teammate, "/", "MailStaff", id, true);
    await owner.getByRole("button", { name: "Team", exact: true }).click();
    await owner.getByRole("button", { name: "Invite a teammate", exact: true }).click();
    await owner.getByLabel("Email address", { exact: true }).fill(member.email);
    await owner.getByRole("button", { name: "Create invitation", exact: true }).click();
    const invitation = await capturedMail(owner, member.email, /Team invitation/);
    const inviteUrl = invitation.Text.match(/http:\/\/localhost:15173\/join-team#[^\s]+/)?.[0];
    expect(Boolean(inviteUrl)).toBe(true);
    await teammate.goto(inviteUrl!);
    await teammate.getByRole("button", { name: "Accept invitation", exact: true }).click();
    await expect(teammate.getByRole("button", { name: "Orders", exact: true })).toBeVisible();
    const admin = await adminContext.newPage();
    await admin.goto("/");
    await admin.getByRole("button", { name: "Sign in to KamerBiz", exact: true }).click();
    await admin.locator('input[name="username"]').fill(process.env.E2E_ADMIN_EMAIL!);
    await admin.locator('input[name="password"]').fill(process.env.E2E_ADMIN_PASSWORD!);
    await admin.getByRole("button", { name: "Sign In", exact: true }).click();
    await admin.getByRole("button", { name: "Administration", exact: true }).click();
    await admin.getByText("Email delivery", { exact: true }).click();
    await admin.getByLabel("Email status", { exact: true }).selectOption("ALL");
    await expect(admin.getByRole("table", { name: "Application email deliveries" })).toContainText(
      "Team invitation",
    );
    await smtpFailure(owner, true);
    await owner.getByRole("button", { name: "Orders", exact: true }).click();
    await owner.getByRole("button", { name: "Record a sale", exact: true }).click();
    const sale = owner.getByRole("dialog");
    await sale.getByRole("button", { name: "Add " + product, exact: true }).click();
    await sale.getByRole("button", { name: "Review sale", exact: true }).click();
    await sale.getByLabel("Payment received and items handed over").check();
    await sale.getByRole("button", { name: "Record sale", exact: true }).click();
    await expect(owner.getByText("Sale recorded.", { exact: true })).toBeVisible();
    // Recording your own sale is quiet. Exercise SMTP retries with an actionable test alert.
    execFileSync("bash", ["../../infra/test/email-fixture.sh", "queued-alert", account.email], {
      stdio: "pipe",
    });
    await admin.getByLabel("Email status", { exact: true }).selectOption("RETRYING");
    await expect
      .poll(
        async () => {
          const updated = admin.waitForResponse(
            (response) =>
              response.url().includes("/admin/email-delivery?") &&
              response.request().method() === "GET",
          );
          await admin.getByRole("button", { name: "Refresh deliveries", exact: true }).click();
          const queue = (await (await updated).json()) as { entries: { failure?: string }[] };
          return queue.entries.filter((row) => row.failure === "TRANSPORT").length;
        },
        { timeout: 15000 },
      )
      .toBeGreaterThan(0);
    await checkAccessibility(admin);
    await smtpFailure(owner, false);
    const notification = await capturedMail(owner, account.email, /Account update/);
    expect(notification.Text).toContain("http://localhost:15173");
    expect(notification.Text).not.toContain("Email cocoa");
    await admin.getByLabel("Email status", { exact: true }).selectOption("SENT");
    await admin.getByRole("button", { name: "Refresh deliveries", exact: true }).click();
    await expect(admin.getByRole("table", { name: "Application email deliveries" })).toContainText(
      "Notification",
    );
    const failedId = execFileSync(
      "bash",
      ["../../infra/test/email-fixture.sh", "failed-alert", account.email],
      { encoding: "utf8" },
    ).trim();
    expect(failedId).toMatch(/^[a-f0-9-]{36}$/);
    await admin.getByLabel("Email status", { exact: true }).selectOption("FAILED");
    await admin.getByRole("button", { name: "Refresh deliveries", exact: true }).click();
    const failedRow = admin.locator('tr[data-email-id="' + failedId + '"]');
    await failedRow.getByRole("button", { name: "Retry email", exact: true }).click();
    const retryDialog = admin.getByRole("dialog", { name: "Retry this email?", exact: true });
    await checkAccessibility(admin);
    await retryDialog.getByRole("button", { name: "Retry email", exact: true }).click();
    await expect(retryDialog).toBeHidden();
    await admin.getByLabel("Email status", { exact: true }).selectOption("SENT");
    await expect
      .poll(
        async () => {
          const updated = admin.waitForResponse(
            (response) =>
              response.url().includes("/admin/email-delivery?") &&
              response.request().method() === "GET",
          );
          await admin.getByRole("button", { name: "Refresh deliveries", exact: true }).click();
          const queue = (await (await updated).json()) as {
            entries: { id: string; status: string }[];
          };
          return queue.entries.filter((row) => row.id === failedId && row.status === "SENT").length;
        },
        { timeout: 15000 },
      )
      .toBe(1);
    await admin.getByRole("button", { name: "FR", exact: true }).click();
    await admin.setViewportSize({ width: 390, height: 844 });
    await checkAccessibility(admin);
    expect(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await admin.screenshot({
      path: test.info().outputPath("email-delivery-mobile.png"),
      fullPage: true,
    });
  } finally {
    await smtpFailure(owner, false);
    execFileSync("bash", ["../../infra/test/email-fixture.sh", "restore"], { stdio: "pipe" });
    await adminContext.close();
    await teammateContext.close();
    await rejectedContext.close();
  }
});

test("settings shows real authenticator status and returns from secure profile and email actions", async ({
  page,
}) => {
  await register(page, "/", "Settings", randomBytes(4).toString("hex"));
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByText("No authenticator app configured.", { exact: true })).toBeVisible();
  await page.route("**/api/v1/account", (route) => route.fulfill({ status: 503 }));
  await page.reload();
  await expect(page.getByRole("button", { name: "Edit profile", exact: true })).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("Could not complete the request.");
  await page.unroute("**/api/v1/account");
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(page.getByRole("button", { name: "Edit profile", exact: true })).toBeEnabled();
  for (const language of ["en", "fr"] as const) {
    await page.getByRole("button", { name: language.toUpperCase(), exact: true }).click();
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(
        page.getByRole("heading", {
          name: language === "fr" ? "Paramètres" : "Settings",
          exact: true,
        }),
      ).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await checkAccessibility(page);
      await page.screenshot({
        path: test.info().outputPath(`settings-${language}-${width}.png`),
        fullPage: true,
      });
    }
  }
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await page.getByRole("button", { name: "Change email", exact: true }).click();
  await expect(page).toHaveURL(/localhost:18081/);
  await expect(page.locator('input[name="email"]')).toBeVisible();
  await page.locator('[name="cancel-aia"]').click();
  await expect(page.getByText("Account update cancelled.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit profile", exact: true }).click();
  await page.locator('input[name="firstName"]').fill("Updated");
  await page.locator('button[type="submit"], input[type="submit"]').first().click();
  await expect(page.getByText("Account update completed.", { exact: true })).toBeVisible();
  await expect(page.getByText("Updated Pilot", { exact: true }).first()).toBeVisible();
  await page.route("**/account/credentials?type=otp", (route) => route.fulfill({ status: 503 }));
  await page.reload();
  await expect(page.getByText("Two-factor status unavailable.", { exact: true })).toBeVisible();
  await page.unroute("**/account/credentials?type=otp");
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByText("No authenticator app configured.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Set up", exact: true }).click();
  await page.locator("#mode-manual").click();
  const secret = (await page.locator("#kc-totp-secret-key").innerText()).replace(/\s/g, "");
  const bits = [...secret]
    .map((char) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(char).toString(2).padStart(5, "0"))
    .join("");
  const bytes = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac("sha1", bytes).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  const otp = ((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).toString().padStart(6, "0");
  await page.locator("#totp").fill(otp);
  await page.locator("#userLabel").fill("Synthetic test authenticator");
  await page.locator("#saveTOTPBtn").click();
  await expect(page.getByText("Authenticator app configured.", { exact: true })).toBeVisible();
});

test("guest confirms a one-time stock alert, receives restock email and unsubscribes", async ({
  page: owner,
  browser,
  baseURL,
}) => {
  const id = runId(),
    name = "Restock cocoa " + id,
    slug = "restock-shop-" + id;
  const guestContext = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  try {
    const guest = await guestContext.newPage();
    await register(owner, "/", "RestockOwner", id);
    await setupStore(owner, "Restock shop " + id, name);
    const store = await (await owner.request.get(`/api/v1/public/stores/${slug}`)).json();
    const product = store.products.find((item: { name: string }) => item.name === name);
    expect(product).toBeTruthy();
    const productUrl = `/store/${slug}/p/${product.id}`;
    async function stock(quantity: number) {
      await owner.getByRole("button", { name: "Edit", exact: true }).click();
      const dialog = owner.getByRole("dialog");
      await dialog.getByLabel("Quantity in stock", { exact: true }).fill(String(quantity));
      await dialog.getByRole("button", { name: "Save product", exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect
        .poll(
          async () =>
            (
              await (
                await owner.request.get(`/api/v1/public/stores/${slug}/products/${product.id}`)
              ).json()
            ).stockQuantity,
        )
        .toBe(quantity);
    }
    function alertLink(mail: CapturedMail) {
      const value = (mail.Text.match(/https?:\/\/[^\s<>"]+/g) ?? []).find((link) =>
        new URL(link).pathname.startsWith("/stock-alerts/"),
      );
      expect(value).toBeTruthy();
      expect(new URL(value!).origin).toBe(new URL(baseURL!).origin);
      return value!;
    }
    await stock(0);
    await guest.goto(productUrl);
    await expect(guest.getByRole("heading", { name, exact: true })).toBeVisible();
    await expect(guest.getByRole("button", { name: "Buy now", exact: true })).toHaveCount(0);
    await guest.getByText("Notify me when available", { exact: true }).click();
    const address = `restock-${id}@example.invalid`;
    await guest.getByLabel("Email address", { exact: true }).fill(address);
    await guest.getByRole("button", { name: "Notify me", exact: true }).click();
    await expect(guest.getByText("Request received. Check your email to confirm.")).toHaveCount(0);
    await guest.getByLabel("Email me once when this product is back in stock.").check();
    await guest.getByRole("button", { name: "Notify me", exact: true }).click();
    await expect(guest.getByText("Request received. Check your email to confirm.")).toBeVisible();
    await checkAccessibility(guest);
    await expect
      .poll(() => guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    const confirmation = await capturedMail(guest, address, /^Confirm your stock alert/);
    const confirmationUrl = alertLink(confirmation);
    await guest.goto(confirmationUrl);
    await expect(guest.getByRole("button", { name: "Confirm alert", exact: true })).toBeVisible();
    const confirmationToken = new URL(confirmationUrl).pathname.split("/")[2];
    const pending = await (
      await guest.request.get(`/api/v1/public/stock-alerts/${confirmationToken}`)
    ).json();
    expect(pending.status).toBe("PENDING");
    expect(JSON.stringify(pending)).not.toContain(address);
    await guest.getByRole("button", { name: "Confirm alert", exact: true }).click();
    await expect(guest.getByText("Your alert is active.", { exact: true })).toBeVisible();
    await stock(4);
    const available = await capturedMail(guest, address, /^A product is back in stock/);
    expect(available.Text).toContain(productUrl);
    const unsubscribeUrl = alertLink(available);
    await guest.goto(unsubscribeUrl);
    await expect(
      guest.getByText("Your availability alert was sent.", { exact: true }),
    ).toBeVisible();
    await guest.getByRole("button", { name: "Unsubscribe", exact: true }).click();
    await expect(guest.getByText("You’re unsubscribed.", { exact: true })).toBeVisible();
    await checkAccessibility(guest);
    await guest.screenshot({
      path: test.info().outputPath("stock-alert-unsubscribed-mobile.png"),
      fullPage: true,
    });
    await stock(0);
    await guest.goto(productUrl);
    await guest.getByText("Notify me when available", { exact: true }).click();
    await guest.screenshot({
      path: test.info().outputPath("stock-alert-product-mobile.png"),
      fullPage: true,
    });
    await guest.getByRole("button", { name: "FR", exact: true }).click();
    await guest
      .getByLabel("Adresse e-mail", { exact: true })
      .fill(`restock-cancel-${id}@example.invalid`);
    await guest
      .getByLabel("Envoyez-moi un e-mail unique au retour en stock de ce produit.")
      .check();
    await guest.getByRole("button", { name: "M’avertir", exact: true }).click();
    const second = await capturedMail(
      guest,
      `restock-cancel-${id}@example.invalid`,
      /^Confirmez votre alerte de stock/,
    );
    const cancelUrl = alertLink(second);
    await guest.goto(cancelUrl);
    await guest.getByRole("button", { name: "Se désinscrire", exact: true }).click();
    await expect(guest.getByText("Vous êtes désinscrit.", { exact: true })).toBeVisible();
    const cancelledToken = new URL(cancelUrl).pathname.split("/")[2];
    expect(
      (await guest.request.post(`/api/v1/public/stock-alerts/${cancelledToken}/confirm`)).status(),
    ).toBe(410);
    await checkAccessibility(guest);
  } finally {
    await guestContext.close();
  }
});
