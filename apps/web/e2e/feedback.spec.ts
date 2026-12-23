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
    return route.fulfill({
      status: 302,
      headers: {
        Location:
          url.searchParams.get("redirect_uri") +
          "#error=login_required&state=" +
          url.searchParams.get("state"),
      },
    });
  });
}

test("mobile guest can inspect the logo and download an itemized receipt with disclosed charges", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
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
          total: 1100,
          withdrawalFee: 100,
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
            type: "MTN_MOMO",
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
    page.getByText("Withdrawal charge included: 100 FCFA", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByRole("heading", { name: "Your order receipt" })).toBeVisible();
  expect(quote?.expectedTotal).toBe("1100.00");
  await expect(page.getByText("Share order summary")).toHaveCount(0);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download receipt" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("KamerBiz-KB-FEEDBACK.html");
  const html = await readFile((await download.path())!, "utf8");
  expect(html).toContain("1 × Synthetic basket · 1 000 FCFA · 1 000 FCFA");
  expect(html).toContain("Withdrawal charge: 100 FCFA");
  expect(html).toContain("22/12/2026");
  expect(html).toContain("payment is subject to the seller");
  expect(html).toContain('href="http://localhost:15173/order-status/synthetic"');
  await expect(page.locator("dl").getByText("Withdrawal charge", { exact: true })).toBeVisible();
});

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
          ? "Recommandez des produits. Suivez vos gains."
          : "Share products. Keep track of what you earn."
        : language === "fr"
          ? "Faites avancer votre boutique. Gardez une vue d’ensemble."
          : "Keep your shop moving. Keep the details together.";
      await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
      await expect(page.locator("#how-it-works li")).toHaveCount(3);
      const question = page.locator("#questions summary").nth(2);
      await question.focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("#questions details").nth(2)).toHaveAttribute("open", "");
      await expect(page.locator("#questions details").nth(2)).toContainText(
        language === "fr" ? "hors de KamerBiz" : "outside KamerBiz",
      );
      for (const width of [320, 390, 768, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
      }
      await page.setViewportSize({ width: 390, height: 844 });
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
