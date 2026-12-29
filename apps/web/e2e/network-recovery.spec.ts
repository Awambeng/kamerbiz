import { expect, test } from "@playwright/test";

// Synthetic browser-only fixtures: no identity service, database or real payments.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kamerbiz-language", "en");
  });
});

test("checkout recovers a timed-out reservation with the same token and reconciles payment", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    // Exercise native cancellation without waiting 30 seconds per failure case.
    AbortSignal.timeout = (milliseconds) => timeout(Math.min(milliseconds, 500));
  });
  const reservations: { checkoutToken: string }[] = [];
  let paymentSubmissions = 0;
  const method = {
    id: "synthetic-method",
    type: "MTN_MOMO",
    recipientName: "Synthetic Shop",
    paymentNumber: "600000000",
  };
  await page.route("**/api/v1/public/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/orders") && route.request().method() === "POST") {
      reservations.push(route.request().postDataJSON());
      if (reservations.length === 1) return; // Response deliberately lost.
      return route.fulfill({
        json: {
          reference: "KB-SYNTHETIC",
          trackingUrl: "/track/synthetic",
          statusUrl: "/order-status/synthetic",
          total: 1000,
          serverTime: new Date().toISOString(),
          reservationExpiresAt: new Date(Date.now() + 900_000).toISOString(),
        },
      });
    }
    if (path.endsWith("/payments")) {
      paymentSubmissions++;
      return; // Submission received, but its response is lost.
    }
    if (path.endsWith("/payment")) return route.fulfill({ json: { status: "SUBMITTED" } });
    if (path.endsWith("/payment-methods")) return route.fulfill({ json: [method] });
    if (path.endsWith("/verification")) return route.fulfill({ json: { verified: false } });
    if (path.endsWith("/whatsapp")) return route.fulfill({ json: false });
    return route.fulfill({
      json: {
        name: "Synthetic Shop",
        slug: "synthetic",
        description: null,
        logoUrl: null,
        city: "Douala",
        region: null,
        deliveryFee: 0,
        phone: null,
        whatsapp: null,
        products: [
          {
            id: "product",
            name: "Synthetic basket",
            description: null,
            category: null,
            price: 1000,
            stockQuantity: 2,
            imageUrl: null,
          },
        ],
      },
    });
  });
  await page.goto("/store/synthetic");
  await page.getByRole("button", { name: "Buy now: Synthetic basket", exact: true }).click();
  await page.getByLabel("Your name").fill("Synthetic shopper");
  await page.getByLabel("Phone number").fill("600000000");
  await page.getByText("Pickup", { exact: true }).click();
  await expect(page.getByLabel("Pickup", { exact: true })).toBeChecked();
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByRole("alert")).toContainText("taking too long");
  await expect(page.getByLabel("Your name")).toHaveValue("Synthetic shopper");
  expect(reservations).toHaveLength(1);
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByText("Pay for your order", { exact: true })).toBeVisible();
  expect(reservations).toHaveLength(2);
  expect(reservations[1].checkoutToken).toBe(reservations[0].checkoutToken);
  await page.getByLabel("Mobile Money transaction reference").fill("SYNTHETIC-ONLY");
  await page.getByLabel(/Payment screenshot/).setInputFiles({
    name: "synthetic.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4AWJSCbL9D8JMDFAAAAAA//+iu436AAAABklEQVQDACuSA2kghaXwAAAAAElFTkSuQmCC",
      "base64",
    ),
  });
  await page.getByRole("button", { name: "Submit payment for review" }).click();
  await expect(page.getByText("Payment under review", { exact: true })).toBeVisible();
  expect(paymentSubmissions).toBe(1);
});

test("tracking waits for a slow refresh before scheduling another poll", async ({ page }) => {
  await page.clock.install();
  let requests = 0;
  let release: (() => Promise<void>) | undefined;
  await page.route("**/api/v1/public/orders/status/synthetic", (route) => {
    requests++;
    release = () =>
      route.fulfill({
        json: {
          reference: "KB-SYNTHETIC",
          status: "NEW",
          fulfilmentStatus: "NOT_ARRANGED",
          paymentStatus: "UNPAID",
        },
      });
  });
  await page.goto("/order-status/synthetic");
  await expect.poll(() => requests).toBe(1);
  await page.clock.fastForward(11_000);
  expect(requests).toBe(1);
  await release!();
  await expect(page.getByText("KB-SYNTHETIC", { exact: true })).toBeVisible();
  await page.clock.fastForward(10_000);
  await expect.poll(() => requests).toBe(2);
  await release!();
});

test("tracking retains order details during a failed refresh and recovers manually", async ({
  page,
}) => {
  let offline = false;
  await page.route("**/api/v1/public/orders/status/synthetic", (route) => {
    if (offline) return route.abort("internetdisconnected");
    return route.fulfill({
      json: {
        reference: "KB-SYNTHETIC",
        status: "NEW",
        fulfilmentStatus: "NOT_ARRANGED",
        paymentStatus: "UNPAID",
      },
    });
  });
  await page.goto("/order-status/synthetic");
  await expect(page.getByText("KB-SYNTHETIC", { exact: true })).toBeVisible();
  offline = true;
  await expect(page.getByRole("alert")).toContainText("Could not refresh", { timeout: 15_000 });
  await expect(page.getByText("KB-SYNTHETIC", { exact: true })).toBeVisible();
  offline = false;
  await page.getByRole("button", { name: "Refresh order" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
