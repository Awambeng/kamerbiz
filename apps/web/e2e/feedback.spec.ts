import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function signedOut(page: Page) {
  // Simulate an unauthenticated SSO result without using a real account or session.
  await page.route("**/protocol/openid-connect/3p-cookies/step1.html", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<script>parent.postMessage("supported", "*")</script>',
    }),
  );
  await page.route("**/protocol/openid-connect/auth?**", (route) => {
    const url = new URL(route.request().url());
    if (page.context().browser()?.browserType().name() !== "webkit") {
      return route.fulfill({
        status: 302,
        headers: {
          Location:
            url.searchParams.get("redirect_uri") +
            "#error=login_required&state=" +
            url.searchParams.get("state"),
        },
      });
    }
    const callback = new URL(url.searchParams.get("redirect_uri")!);
    callback.hash = new URLSearchParams({
      error: "login_required",
      state: url.searchParams.get("state")!,
    }).toString();
    // WebKit cannot fulfill a mocked redirect status; navigate the probe frame instead.
    return route.fulfill({
      contentType: "text/html",
      body: `<script>location.replace(${JSON.stringify(callback.href)})</script>`,
    });
  });
}

for (const network of [
  { type: "MTN_MOMO", code: "*126#" },
  { type: "ORANGE_MONEY", code: "#150#" },
]) {
  test(`mobile guest can inspect the logo and download an itemized receipt (${network.type})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "canShare", {
        configurable: true,
        value: (data: ShareData) => Boolean(data.files?.length),
      });
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async (data: ShareData) => {
          Object.assign(window, {
            sharedReceipt: {
              name: data.files?.[0]?.name,
              type: data.files?.[0]?.type,
              active: navigator.userActivation?.isActive,
            },
          });
        },
      });
    });
    await page.addInitScript(() => localStorage.setItem("kamerbiz-language", "en"));
    let quote: { expectedTotal: string } | undefined;
    const logo =
      "data:image/svg+xml," +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="green"/></svg>',
      );
    await page.route("**/api/v1/public/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/orders")) {
        quote = route.request().postDataJSON();
        return route.fulfill({
          json: {
            reference: "KB-FEEDBACK",
            total: 1000,
            withdrawalFee: 0,
            createdAt: "2026-12-22T09:00:00Z",
            serverTime: new Date().toISOString(),
            reservationExpiresAt: new Date(Date.now() + 900000).toISOString(),
            trackingUrl: "/track/synthetic",
            statusUrl: "/order-status/synthetic",
          },
        });
      }
      if (path.endsWith("/payment-methods"))
        return route.fulfill({
          json: [
            {
              id: "mtn",
              type: network.type,
              recipientName: "Synthetic Shop",
              paymentNumber: "600000000",
              withdrawalFee: 100,
            },
          ],
        });
      if (path.endsWith("/verification")) return route.fulfill({ json: { verified: false } });
      if (path.endsWith("/whatsapp")) return route.fulfill({ json: false });
      return route.fulfill({
        json: {
          name: "Synthetic Shop",
          slug: "synthetic",
          logoUrl: logo,
          deliveryFee: 0,
          country: "Cameroon",
          products: [{ id: "basket", name: "Synthetic basket", price: 1000, stockQuantity: 3 }],
        },
      });
    });
    await page.goto("/store/synthetic");
    await page.getByRole("button", { name: "View logo for Synthetic Shop" }).click();
    await expect(page.getByRole("dialog").getByRole("img")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Buy now: Synthetic basket", exact: true }).click();
    await page.getByLabel("Your name").fill("Synthetic shopper");
    await page.getByLabel("Phone number").fill("600000000");
    await page.getByText("Pickup", { exact: true }).click();
    await expect(
      page.getByText("Mobile Money fees are paid separately.", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText(/Withdrawal charge included/)).toHaveCount(0);
    await page.getByRole("button", { name: "Continue to payment" }).click();
    await expect(page.getByRole("heading", { name: "Your order receipt" })).toHaveCount(0);
    expect(quote?.expectedTotal).toBe("1000.00");
    await expect(page.getByText(`Dial ${network.code}`, { exact: true })).toBeVisible();
    await expect(
      page.getByText(
        "Send this amount to the vendor. Pay any network fees shown on your phone separately.",
        { exact: true },
      ),
    ).toBeVisible();
    const submit = page.getByRole("button", { name: "Submit payment for review", exact: true });
    await expect(submit).toBeDisabled();
    await page.getByLabel(/Payment screenshot/).setInputFiles({
      name: "synthetic.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4AWJSCbL9D8JMDFAAAAAA//+iu436AAAABklEQVQDACuSA2kghaXwAAAAAElFTkSuQmCC",
        "base64",
      ),
    });
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(page.getByRole("heading", { name: "Your order receipt" })).toBeVisible();
    await expect(page.getByText("Share order summary")).toHaveCount(0);
    const receiptPageUrl = page.url();
    const pageCount = page.context().pages().length;
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download receipt" }).click();
    const download = await downloadPromise;
    await expect(page).toHaveURL(receiptPageUrl);
    expect(page.context().pages()).toHaveLength(pageCount);
    expect(download.suggestedFilename()).toBe("KamerBiz-KB-FEEDBACK.pdf");
    const pdf = await readFile((await download.path())!);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.toString("latin1")).toContain("/FontFile2");
    expect(pdf.toString("latin1")).toContain(new URL("/order-status/synthetic", page.url()).href);
    await download.saveAs(test.info().outputPath("customer-receipt.pdf"));
    await page.getByRole("button", { name: "Save or share PDF", exact: true }).click();
    const shared = await page.evaluate(
      () =>
        (window as unknown as { sharedReceipt: { name: string; type: string; active: boolean } })
          .sharedReceipt,
    );
    expect(shared.name).toBe("KamerBiz-KB-FEEDBACK.pdf");
    expect(shared.type).toBe("application/pdf");
    expect(shared.active).toBe(true);

    const receipt = page.getByRole("heading", { name: "Your order receipt" }).locator("..");
    await expect(receipt.getByText("Items subtotal", { exact: true })).toBeVisible();
    await expect(receipt.getByText("Vendor withdrawal fee", { exact: true })).toHaveCount(0);
  });
}

test("mobile landing footer ends the document and layout shifts stay within the good threshold", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    (window as unknown as { cls: number }).cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        if (!(entry as PerformanceEntry & { hadRecentInput: boolean }).hadRecentInput)
          (window as unknown as { cls: number }).cls += (
            entry as PerformanceEntry & { value: number }
          ).value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await signedOut(page);
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Register a business", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.locator("footer").scrollIntoViewIfNeeded();
  const layout = await page.evaluate(() => ({
    footer: document.querySelector("footer")!.getBoundingClientRect().bottom + scrollY,
    height: document.documentElement.scrollHeight,
    width: document.documentElement.scrollWidth,
    viewport: innerWidth,
    cls: (window as unknown as { cls: number }).cls,
  }));
  expect(layout.height - layout.footer).toBeLessThanOrEqual(1);
  expect(layout.width).toBe(layout.viewport);
  expect(layout.cls).toBeLessThanOrEqual(0.1);
  console.log("Mobile landing CLS:", layout.cls);
});

test("landing explains each account type, FAQ and registration in both languages", async ({
  page,
}) => {
  await signedOut(page);
  for (const agent of [false, true]) {
    await page.goto(agent ? "/agent" : "/");
    for (const language of ["en", "fr"] as const) {
      await page.getByRole("button", { name: language.toUpperCase(), exact: true }).click();
      const title = agent
        ? language === "fr"
          ? "Choisissez vos produits. Suivez vos gains."
          : "Choose products. Follow your earnings."
        : language === "fr"
          ? "Tout pour votre quotidien."
          : "Built around your daily work.";
      await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
      await expect(page.locator("#homepage-title")).toBeVisible();
      const heroPhoto = page.locator(".landing-hero-photo img");
      await expect
        .poll(() =>
          heroPhoto.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
        )
        .toBe(true);
      const preview = page.locator(".landing-preview");
      const choices = preview.getByRole("button");
      for (const index of [0, 1, 2]) {
        await choices.nth(index).focus();
        await page.keyboard.press("Enter");
        await expect(choices.nth(index)).toHaveAttribute("aria-pressed", "true");
        await expect(page).toHaveURL(new RegExp(`preview=${["shop", "orders", "agents"][index]}`));
        if (index === 1)
          await expect(preview).toContainText(
            language === "fr" ? "Paiement non soumis" : "Payment not submitted",
          );
        if (index === 2)
          await expect(preview).toContainText(language === "fr" ? "30 jours" : "30 days");
      }
      await page.reload();
      await expect(choices.nth(2)).toHaveAttribute("aria-pressed", "true");
      await choices.nth(agent ? 2 : 0).click();
      await expect
        .poll(() =>
          preview
            .locator("img")
            .first()
            .evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
        )
        .toBe(true);
      await expect(page.locator("#how-it-works li")).toHaveCount(3);
      const question = page.locator("#questions summary").nth(2);
      await question.focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("#questions details").nth(2)).toHaveAttribute("open", "");
      await expect(page.locator("#questions details").nth(2)).toContainText(
        language === "fr" ? "hors de KamerBiz" : "outside KamerBiz",
      );
      for (const width of [320, 390, 768, 1280, 1920]) {
        await page.setViewportSize({ width, height: 844 });
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect(heroPhoto).toBeInViewport({ ratio: 1 });
        await expect
          .poll(() => heroPhoto.evaluate((image: HTMLImageElement) => image.currentSrc))
          .toContain(width < 768 ? "kamerbiz-market-hero-small.webp" : "kamerbiz-market-hero.webp");
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        for (const index of [0, 1, 2]) {
          await choices.nth(index).click();
          expect(
            await preview.evaluate((element) => element.scrollWidth <= element.clientWidth),
          ).toBe(true);
        }
        await choices.nth(agent ? 2 : 0).click();
        const hero = await page.locator(".landing-hero").boundingBox();
        expect(Math.round(hero!.x)).toBe(0);
        expect(Math.round(hero!.width)).toBe(
          await page.evaluate(() => document.documentElement.clientWidth),
        );
      }
      await page.setViewportSize({ width: 1440, height: 960 });
      await page.evaluate(() => {
        (document.activeElement as HTMLElement)?.blur();
        window.scrollTo(0, 0);
      });
      await page.mouse.move(0, 0);
      await page.screenshot({
        path: test
          .info()
          .outputPath(`landing-${agent ? "agent" : "business"}-${language}-desktop.png`),
      });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.mouse.move(0, 0);
      await page.screenshot({
        path: test
          .info()
          .outputPath(`landing-${agent ? "agent" : "business"}-${language}-phone.png`),
      });
      const result = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(
        result.violations.map((v) => ({ rule: v.id, targets: v.nodes.map((n) => n.target) })),
      ).toEqual([]);
      await page.screenshot({
        path: test.info().outputPath(`landing-${agent ? "agent" : "business"}-${language}.png`),
        fullPage: true,
      });
      await page.setViewportSize({ width: 1280, height: 844 });
    }
  }
  await page.evaluate(() => {
    localStorage.setItem("kamerbiz-theme", "dark");
  });
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
  await page.route("**/protocol/openid-connect/registrations?**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<p>Registration fixture</p>" }),
  );
  await page.getByRole("button", { name: "Créer mon compte agent", exact: true }).click();
  await expect(page).toHaveURL(/registrations/);
  expect(new URL(page.url()).searchParams.get("redirect_uri")).toBe(
    new URL("/agent", test.info().project.use.baseURL).href,
  );
  expect(new URL(page.url()).searchParams.get("ui_locales")).toBe("fr");
});

test("sales agents are discoverable from navigation and their own signup panel", async ({
  page,
}) => {
  await signedOut(page);
  await page.route("**/protocol/openid-connect/registrations?**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<p>Registration fixture</p>" }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  for (const language of ["en", "fr"] as const) {
    await page.goto("/");
    await page.getByRole("button", { name: language.toUpperCase(), exact: true }).click();
    const navigation = page.getByRole("navigation", {
      name: language === "fr" ? "Type de compte" : "Account type",
      exact: true,
    });
    const agents = navigation.getByRole("link", {
      name: language === "fr" ? "Agents commerciaux" : "Sales agents",
      exact: true,
    });
    const businesses = navigation.getByRole("link", {
      name: language === "fr" ? "Entreprises" : "Businesses",
      exact: true,
    });
    await expect(agents).toBeInViewport();
    await agents.click();
    await expect(page).toHaveURL(/\/agent$/);
    await expect(agents).toHaveAttribute("aria-current", "page");
    await businesses.click();
    await expect(businesses).toHaveAttribute("aria-current", "page");
    const panel = page.getByRole("region", {
      name: language === "fr" ? "Pour les agents commerciaux" : "For sales agents",
      exact: true,
    });
    await expect(panel.getByRole("heading", { level: 2 })).toBeVisible();
    if (language === "fr") {
      await page.evaluate(() => localStorage.setItem("kamerbiz-theme", "dark"));
      await page.reload();
      await expect(page.locator("html")).toHaveClass(/dark/);
    }
    await page.setViewportSize({ width: 1440, height: 960 });
    await panel.screenshot({
      path: test.info().outputPath(`sales-agent-panel-${language}-desktop.png`),
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await panel.scrollIntoViewIfNeeded();
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await page.screenshot({
      path: test.info().outputPath(`sales-agent-panel-${language}-phone.png`),
    });
    await panel
      .getByRole("button", {
        name: language === "fr" ? "S’inscrire comme agent commercial" : "Register as a sales agent",
        exact: true,
      })
      .click();
    await expect(page).toHaveURL(/registrations/);
    expect(new URL(page.url()).searchParams.get("redirect_uri")).toBe(
      new URL("/agent", test.info().project.use.baseURL).href,
    );
    expect(new URL(page.url()).searchParams.get("ui_locales")).toBe(language);
  }
});

test.describe("homepage mobile reflow and motion", () => {
  test.use({ isMobile: true, hasTouch: true });

  test("content fits narrow phones and enlarged text without clipping", async ({ page }) => {
    await signedOut(page);
    for (const path of ["/", "/agent"]) {
      for (const language of ["en", "fr"] as const) {
        await page.goto(path);
        await page.getByRole("button", { name: language.toUpperCase(), exact: true }).click();
        await page.evaluate(() => document.fonts.ready);
        for (const width of [280, 320, 360, 390, 430, 640, 767, 768, 820]) {
          await page.setViewportSize({ width, height: 844 });
          for (const view of [0, 1, 2]) {
            await page.locator(".landing-preview-switch button").nth(view).click();
            const overflow = await page.evaluate(() => {
              const viewport = document.documentElement.clientWidth;
              return Array.from(
                document.querySelectorAll<HTMLElement>(".landing-surface *"),
              ).flatMap((element) => {
                const rect = element.getBoundingClientRect();
                const style = getComputedStyle(element);
                if (
                  !rect.width ||
                  !rect.height ||
                  style.position === "fixed" ||
                  style.position === "absolute" ||
                  element.closest("svg")
                )
                  return [];
                if (
                  rect.left < -1 ||
                  rect.right > viewport + 1 ||
                  element.scrollWidth > element.clientWidth + 2
                )
                  return [
                    {
                      tag: element.tagName,
                      text: element.textContent?.trim().slice(0, 60),
                      width: element.clientWidth,
                      scroll: element.scrollWidth,
                    },
                  ];
                return [];
              });
            });
            expect(overflow, `${path} ${language} ${width}px preview ${view}`).toEqual([]);
            expect(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            ).toBe(true);
          }
        }
        await page.setViewportSize({ width: 320, height: 844 });
        await page.addStyleTag({ content: "html { font-size: 24px; }" });
        for (const view of [0, 1, 2]) {
          await page.locator(".landing-preview-switch button").nth(view).click();
          const clipped = await page.locator(".landing-surface").evaluate((root) =>
            Array.from(root.querySelectorAll<HTMLElement>("h1, h2, h3, p, button, a, dt, dd"))
              .filter((element) => {
                const rect = element.getBoundingClientRect();
                return (
                  rect.width > 0 &&
                  getComputedStyle(element).position !== "fixed" &&
                  (rect.left < -1 ||
                    rect.right > innerWidth + 1 ||
                    element.scrollWidth > element.clientWidth + 2)
                );
              })
              .map((element) => element.textContent?.trim().slice(0, 60)),
          );
          expect(clipped, `${path} ${language} enlarged text preview ${view}`).toEqual([]);
        }
      }
    }
  });

  test("motion enhances entry and previews while respecting reduced motion", async ({ page }) => {
    await signedOut(page);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    const headline = page.locator(".landing-hero-copy");
    await expect(headline).toHaveCSS("animation-name", "landing-enter");
    const role = page.locator(".landing-role-section");
    await role.scrollIntoViewIfNeeded();
    await expect(role).toHaveAttribute("data-motion-visible", "true");
    await page.locator("#how-it-works").scrollIntoViewIfNeeded();
    await expect(page.locator("#how-it-works")).toHaveAttribute("data-motion-visible", "true");
    await expect(page.locator(".landing-steps li").last()).toHaveCSS(
      "animation-name",
      "landing-reveal",
    );
    await page.locator(".landing-preview-switch button").nth(1).click();
    await expect(page.locator(".landing-preview-view")).toHaveCSS(
      "animation-name",
      "landing-preview-enter",
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect(headline).toHaveCSS("animation-name", "none");
    await expect(headline).toHaveCSS("opacity", "1");
    await role.scrollIntoViewIfNeeded();
    await expect(role).toHaveCSS("animation-name", "none");
    await expect(role).toHaveCSS("opacity", "1");
    await page.locator(".landing-preview-switch button").nth(2).click();
    await expect(page.locator(".landing-preview-view")).toHaveCSS("animation-name", "none");
    await expect(page.locator(".landing-preview-view")).toHaveCSS("opacity", "1");
  });
});

test("agent selections fit phones and guests can return to their agent and recent stores", async ({
  page,
}) => {
  await signedOut(page);
  await page.route("**/api/v1/public/agents/demo**", (route) =>
    route.fulfill({
      json: {
        name: "Demo agent",
        introduction: "Local products ".repeat(12),
        products: [
          {
            productId: "basket",
            name: "A-long-product-name-".repeat(8),
            businessName: "Synthetic Shop",
            city: "Douala",
            category: "Accessories",
            price: "1000",
            referralUrl: "/api/v1/public/referrals/synthetic",
          },
        ],
        hasNext: false,
      },
    }),
  );
  await page.route("**/api/v1/public/stores/synthetic**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/payment-methods")) return route.fulfill({ json: [] });
    if (path.endsWith("/verification")) return route.fulfill({ json: { verified: false } });
    if (path.endsWith("/whatsapp")) return route.fulfill({ json: false });
    return route.fulfill({
      json: {
        name: "Synthetic Shop",
        slug: "synthetic",
        country: "Cameroon",
        deliveryFee: 0,
        products: [{ id: "basket", name: "Basket", price: 1000, stockQuantity: 3 }],
      },
    });
  });
  await page.route("**/api/v1/public/referrals/synthetic", (route) =>
    route.fulfill({ status: 302, headers: { Location: "/store/synthetic/p/basket" } }),
  );
  await page.goto("/agents/demo");
  for (const language of ["en", "fr"]) {
    await page.getByRole("button", { name: language.toUpperCase(), exact: true }).click();
    for (const width of [280, 320, 390, 640, 768]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await page.screenshot({
    path: test.info().outputPath("agent-selection-phone.png"),
    fullPage: true,
  });
  await page.getByRole("link", { name: /View product/ }).click();
  await expect(page).toHaveURL(/\/store\/synthetic/);
  await page.getByRole("link", { name: "Back to your agent’s selection", exact: true }).click();
  await expect(page).toHaveURL(/\/agents\/demo$/);
  await page.goto("/");
  const recent = page.getByRole("region", { name: "Your recent stores", exact: true });
  await expect(recent.getByRole("link", { name: "Demo agent", exact: true })).toHaveAttribute(
    "href",
    "/agents/demo",
  );
  await expect(recent.getByRole("link", { name: "Synthetic Shop", exact: true })).toHaveAttribute(
    "href",
    "/store/synthetic",
  );
});
