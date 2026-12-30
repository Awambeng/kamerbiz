import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { transformWithOxc } from "vite";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const jsxRuntimeUrl = pathToFileURL(require.resolve("react/jsx-runtime")).href;
let moduleSequence = 0;

const passthrough = (Tag = "div") =>
  function Stub({ children, ...props }) {
    return React.createElement(
      Tag,
      {
        ...(props.disabled !== undefined ? { disabled: props.disabled } : {}),
        ...(props.href !== undefined ? { href: props.href } : {}),
      },
      children,
    );
  };

const ui = {
  Button: passthrough("button"),
  Input: (props) =>
    React.createElement("input", {
      disabled: props.disabled,
      placeholder: props.placeholder,
      "aria-label": props["aria-label"],
    }),
  Textarea: passthrough("textarea"),
  Label: passthrough("label"),
  Badge: passthrough("span"),
  Card: passthrough(),
  CardContent: passthrough(),
  CardHeader: passthrough(),
  CardTitle: passthrough("h3"),
  CardDescription: passthrough("p"),
  EmptyState: ({ title, description, action }) =>
    React.createElement("div", null, title, description, action),
  StatusBadge: ({ label }) => React.createElement("span", null, label),
  Dialog: ({ open, children }) => (open ? React.createElement("div", null, children) : null),
  DialogContent: passthrough(),
  DialogHeader: passthrough(),
  DialogFooter: passthrough(),
  PaymentMark: () => React.createElement("span"),
  PaymentMethodCard: ({ type, paymentNumber }) =>
    React.createElement("span", null, `${type} `, paymentNumber),
  Table: passthrough("table"),
  TableBody: passthrough("tbody"),
  TableCell: passthrough("td"),
  TableHead: passthrough("th"),
  TableHeader: passthrough("thead"),
  TableRow: passthrough("tr"),
  DialogTitle: passthrough("h2"),
  DialogDescription: passthrough("p"),
};

const icons = new Proxy({}, { get: () => () => React.createElement("span") });
const BrandLogo = () => React.createElement("span", null, "KamerBiz");

const orderStatusLabel = (language, value) => {
  const labels = {
    en: {
      NEW: "New",
      ACCEPTED: "Accepted",
      REJECTED: "Rejected",
      COMPLETED: "Completed",
      NOT_ARRANGED: "Not arranged",
      PREPARING: "Preparing",
      READY_FOR_PICKUP: "Ready for pickup",
      DISPATCHED: "Dispatched",
      DELIVERED: "Delivered",
    },
    fr: {
      NEW: "Nouvelle",
      ACCEPTED: "Acceptée",
      REJECTED: "Refusée",
      COMPLETED: "Terminée",
      NOT_ARRANGED: "Non planifiée",
      PREPARING: "En préparation",
      READY_FOR_PICKUP: "Prête au retrait",
      DISPATCHED: "Expédiée",
      DELIVERED: "Livrée",
    },
  };
  return labels[language][value] ?? value.toLowerCase();
};

const nextFulfilmentStatuses = (method, current) => {
  if (current === "PREPARING") {
    return method === "PICKUP" ? ["READY_FOR_PICKUP"] : ["DISPATCHED"];
  }
  if (current === "READY_FOR_PICKUP" && method === "PICKUP") return ["COMPLETED"];
  if (current === "DISPATCHED" && method === "DELIVERY") return ["DELIVERED"];
  return [];
};

function mockReact(stateValues = []) {
  let stateIndex = 0;
  return {
    createElement: React.createElement,
    useState(initialValue) {
      const index = stateIndex++;
      return [index < stateValues.length ? stateValues[index] : initialValue, () => {}];
    },
    useEffect() {},
    useRef(initialValue) {
      return { current: initialValue };
    },
    useCallback(callback) {
      return callback;
    },
  };
}

async function loadPage(path, stateValues = []) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const importsRemoved = source
    .replace(
      '"./recentStores.mjs"',
      JSON.stringify(new URL("./recentStores.mjs", import.meta.url).href),
    )
    .replace('import StockAlertForm from "./StockAlertForm";', "const StockAlertForm = () => null;")
    .replace(
      'import CustomerReceipt from "./CustomerReceipt";',
      "const CustomerReceipt = () => null;",
    )
    .replace(
      'import LogoPreview from "../components/LogoPreview";',
      "const LogoPreview = () => null;",
    )
    .replace(
      '"../network/request.mjs"',
      JSON.stringify(new URL("../network/request.mjs", import.meta.url).href),
    )
    .replace(
      'import { PublicVerificationBadge } from "./VerificationBadge";',
      "const PublicVerificationBadge = () => null;",
    )
    .replace('import ProductGallery from "./ProductGallery";', "const ProductGallery = () => null;")
    .replace(
      '"./checkoutAmounts.mjs"',
      JSON.stringify(new URL("./checkoutAmounts.mjs", import.meta.url).href),
    )
    .replace(/import ShareOrder[^;]+;/, "const ShareOrder = () => null;")
    .replace('import OrderHistory from "./OrderHistory";', "const OrderHistory = () => null;")
    .replace('import Refunds from "./Refunds";', "const Refunds = () => null;")
    .replace(
      'import ShopSale, { ShopSaleReceipt } from "./ShopSale";',
      "const ShopSale = () => null; const ShopSaleReceipt = () => null;",
    )
    .replace('import { QueueFilters } from "./QueueControls";', "const QueueFilters = () => null;")
    .replace(
      'import { useLanguage } from "../lib/language";',
      'const useLanguage = () => globalThis.__pageMocks.React.useState("en");',
    )
    .replace(/import CheckoutPayment,[^;]+;/, "const CheckoutPayment = () => null;")
    .replace(
      /import \{[^}]+\} from "react";/,
      "const { useCallback, useEffect, useRef, useState } = globalThis.__pageMocks.React;",
    )
    .replace(
      /import \{ useApi \} from "\.\.\/auth\/api";/,
      "const { useApi } = globalThis.__pageMocks;",
    )
    .replace(
      /import \{ nextFulfilmentStatuses, orderStatusLabel \} from "\.\/orderStatus";/,
      "const { nextFulfilmentStatuses, orderStatusLabel } = globalThis.__pageMocks;",
    )
    .replace(
      /import \{ orderStatusLabel \} from "\.\.\/orders\/orderStatus";/,
      "const { orderStatusLabel } = globalThis.__pageMocks;",
    )
    .replace(/import "\.\/orders\.css";/, "")
    .replace(/import "\.\/storefront\.css";/, "")
    .replace(/import "\.\.\/orders\/payment\.css";/, "")
    .replace(/import "\.\/payment\.css";/, "")
    .replace(
      /import \{([^;]*?)\} from "[^"]*components\/ui\/[^"]+";/g,
      (_, names) => `const {${names}} = globalThis.__pageMocks.UI;`,
    )
    .replace(
      /import \{ ThemeToggle \} from "[^"]*components\/theme-toggle";/,
      "const { ThemeToggle } = globalThis.__pageMocks;",
    )
    .replace(
      /import \{ updateWithViewTransition \} from "[^"]*lib\/view-transition";/,
      "const { updateWithViewTransition } = globalThis.__pageMocks;",
    )
    .replace(
      /import \{ Logo \} from "[^"]*components\/brand\/logo";/,
      "const { Logo } = globalThis.__pageMocks;",
    )
    .replace(
      /import \{([^;]*?)\} from "lucide-react";/g,
      (_, names) => `const {${names}} = globalThis.__pageMocks.Icons;`,
    );

  globalThis.__pageMocks = {
    React: mockReact(stateValues),
    UI: ui,
    Icons: icons,
    Logo: BrandLogo,
    ThemeToggle: () => React.createElement("button", { type: "button", "aria-label": "Theme" }),
    updateWithViewTransition: (update) => update(),
    useApi: () => async () => ({ ok: true, json: async () => [] }),
    orderStatusLabel,
    nextFulfilmentStatuses,
  };

  const compiled = await transformWithOxc(importsRemoved, path, {
    jsx: { runtime: "automatic" },
  });
  const code = compiled.code.replaceAll('"react/jsx-runtime"', JSON.stringify(jsxRuntimeUrl));
  const encoded = Buffer.from(`${code}\n// module ${moduleSequence++}`).toString("base64");
  const componentModule = await import(`data:text/javascript;base64,${encoded}`);
  return componentModule.default;
}

const store = {
  name: "Grace Fashion",
  slug: "grace-fashion",
  description: "Everyday fashion, made easy.",
  logoUrl: null,
  city: "Douala",
  region: "Littoral",
  phone: "677000000",
  whatsapp: "677000000",
  products: [
    {
      id: "product-1",
      name: "Blue Jeans",
      description: "Classic denim",
      category: "Fashion",
      price: 12000,
      stockQuantity: 5,
      imageUrl: null,
    },
  ],
};

test("vendor orders page shows loading instead of a premature empty state", async () => {
  const OrdersPage = await loadPage("../orders/OrdersPage.tsx");
  const html = renderToStaticMarkup(
    React.createElement(OrdersPage, { businessId: "business-1", language: "en" }),
  );

  assert.match(html, /Loading orders/);
  assert.doesNotMatch(html, /No orders yet/);
});

test("vendor orders page renders order details and French status labels", async () => {
  const order = {
    id: "order-1",
    reference: "KB-123456789ABC",
    customerName: "Customer",
    phone: "677000000",
    fulfilmentMethod: "PICKUP",
    deliveryAddress: null,
    note: null,
    status: "ACCEPTED",
    fulfilmentStatus: "PREPARING",
    total: 24000,
    createdAt: "2026-11-28T10:00:00Z",
    items: [{ name: "Blue Jeans", unitPrice: 12000, quantity: 2, total: 24000 }],
  };
  const OrdersPage = await loadPage("../orders/OrdersPage.tsx", [
    [order],
    null,
    false,
    "",
    0,
    false,
    "",
    "",
    "order-1",
  ]);
  const html = renderToStaticMarkup(
    React.createElement(OrdersPage, { businessId: "business-1", language: "fr" }),
  );

  assert.match(html, /KB-123456789ABC/);
  assert.match(html, /Acceptée/);
  assert.match(html, /En préparation/);
  assert.match(html, /Prête au retrait/);
});

test("public storefront renders the business catalogue and contact details", async () => {
  globalThis.window = { location: { pathname: "/store/grace-fashion" } };
  const StorefrontPage = await loadPage("./StorefrontPage.tsx", ["en", store, false, "", {}]);
  const html = renderToStaticMarkup(React.createElement(StorefrontPage));

  assert.match(html, /Grace Fashion/);
  assert.match(html, /Blue Jeans/);
  assert.match(html, /FCFA/);
  assert.match(html, /tel:677000000/);
  assert.match(html, /href="https:\/\/wa\.me\/237677000000"/);
});

test("public storefront provides guest checkout without requiring an account", async () => {
  globalThis.window = { location: { pathname: "/store/grace-fashion" } };
  const StorefrontPage = await loadPage("./StorefrontPage.tsx", [
    "en",
    store,
    false,
    "",
    { "product-1": 1 },
    true,
    "",
    "",
    "DELIVERY",
    "",
    false,
    "",
    "",
    "",
    [
      {
        id: "method-1",
        type: "MTN_MOMO",
        recipientName: "Grace Fashion",
        paymentNumber: "677000000",
      },
    ],
  ]);
  const html = renderToStaticMarkup(React.createElement(StorefrontPage));

  assert.match(html, /Checkout/);
  assert.match(html, /Your name/);
  assert.match(html, /Phone number/);
  assert.match(html, /Delivery address/);
  assert.match(html, /Continue to payment/);
  assert.match(html, /Payment options/);
  assert.match(html, /Order total/);
  assert.match(html, /Grace Fashion/);
  assert.doesNotMatch(html, /677000000/);
  assert.match(html, /FCFA/);
  assert.doesNotMatch(html, /Sign in|Create account/);
});

test("checkout labels known and unknown payment methods without misclassifying them", async () => {
  globalThis.window = { location: { pathname: "/store/grace-fashion" } };
  const StorefrontPage = await loadPage("./StorefrontPage.tsx", [
    "en",
    store,
    false,
    "",
    { "product-1": 1 },
    true,
    "",
    "",
    "DELIVERY",
    "",
    false,
    "",
    "",
    "",
    [
      {
        id: "method-1",
        type: "AIRTEL_MONEY",
        recipientName: "Grace Fashion",
        paymentNumber: "677000000",
      },
    ],
  ]);
  const html = renderToStaticMarkup(React.createElement(StorefrontPage));
  assert.match(html, /AIRTEL_MONEY/);
  assert.doesNotMatch(html, /Orange Money/);
});

test("customer tracking page renders the translated order progress", async () => {
  globalThis.window = { location: { pathname: "/track/private-token" } };
  const TrackingPage = await loadPage("./OrderTrackingPage.tsx", [
    {
      reference: "KB-123456789ABC",
      status: "NEW",
      fulfilmentStatus: "NOT_ARRANGED",
      paymentStatus: "UNPAID",
    },
    { status: "UNPAID", rejectionReason: null, attempts: 0, amount: 24000 },
    [
      {
        id: "method-1",
        type: "MTN_MOMO",
        recipientName: "Grace Fashion",
        paymentNumber: "677000000",
      },
    ],
    "fr",
    false,
  ]);
  const html = renderToStaticMarkup(React.createElement(TrackingPage));

  assert.match(html, /KB-123456789ABC/);
  assert.match(html, /Nouvelle/);
  assert.match(html, /Non planifiée/);
  assert.match(html, /Montant à payer/);
  assert.match(html, /Capture du paiement/);
  assert.match(html, /Envoyer la preuve de paiement/);
});

test("vendor payment workspace exposes bilingual payment controls", async () => {
  const PaymentsPage = await loadPage("../orders/PaymentsPage.tsx", [
    [
      {
        type: "MTN_MOMO",
        recipientName: "Grace Fashion",
        paymentNumber: "677000000",
        enabled: true,
      },
      { type: "ORANGE_MONEY", recipientName: "", paymentNumber: "", enabled: false },
    ],
    [],
    false,
    "",
    "",
    "",
    "",
    "",
  ]);
  const html = renderToStaticMarkup(
    React.createElement(PaymentsPage, { businessId: "business-1", language: "fr", role: "OWNER" }),
  );
  assert.match(html, /Moyens de paiement/);
  assert.match(html, /MTN Mobile Money/);
  assert.match(html, /Orange Money/);
  assert.match(html, /Numéro de paiement/);
  assert.match(html, /Preuves de paiement/);
  assert.match(html, /Enregistrer/);
});

test("customer tracking renders verified and rejected payment states in French", async () => {
  const verifiedPage = await loadPage("./OrderTrackingPage.tsx", [
    {
      reference: "KB-123456789ABC",
      status: "NEW",
      fulfilmentStatus: "NOT_ARRANGED",
      paymentStatus: "VERIFIED",
    },
    { status: "VERIFIED", rejectionReason: null, attempts: 1, amount: 24000 },
    [],
    "fr",
    false,
  ]);
  const verified = renderToStaticMarkup(React.createElement(verifiedPage));
  assert.match(verified, /Paiement vérifié/);
  assert.doesNotMatch(verified, /Capture du paiement/);

  const rejectedPage = await loadPage("./OrderTrackingPage.tsx", [
    {
      reference: "KB-123456789ABC",
      status: "NEW",
      fulfilmentStatus: "NOT_ARRANGED",
      paymentStatus: "REJECTED",
    },
    { status: "REJECTED", rejectionReason: "Montant incorrect", attempts: 1, amount: 24000 },
    [
      {
        id: "method-1",
        type: "ORANGE_MONEY",
        recipientName: "Grace Fashion",
        paymentNumber: "699000000",
      },
    ],
    "fr",
    false,
  ]);
  const rejected = renderToStaticMarkup(React.createElement(rejectedPage));
  assert.match(rejected, /Paiement refusé/);
  assert.match(rejected, /Montant incorrect/);
  assert.match(rejected, /Capture du paiement/);
});

test("vendor payment queue shows the customer order reference and review actions in French", async () => {
  const PaymentsPage = await loadPage("../orders/PaymentsPage.tsx", [
    [
      {
        type: "MTN_MOMO",
        recipientName: "Grace Fashion",
        paymentNumber: "677000000",
        enabled: true,
      },
    ],
    [
      {
        id: "payment-1",
        orderId: "order-uuid",
        orderReference: "KB-123456789ABC",
        attempt: 1,
        method: "MTN_MOMO",
        recipientName: "Grace Fashion",
        paymentNumber: "677000000",
        amount: 24000,
        status: "SUBMITTED",
        rejectionReason: null,
      },
    ],
    false,
    "",
    "",
    "",
    "",
    "",
    0,
    false,
    true,
    0,
    "",
    "",
    "payment-1",
  ]);
  const html = renderToStaticMarkup(
    React.createElement(PaymentsPage, {
      businessId: "business-1",
      language: "fr",
      role: "OWNER",
    }),
  );
  assert.match(html, /KB-123456789ABC/);
  assert.doesNotMatch(html, /order-uuid/);
  assert.match(html, /Vérifier le paiement/);
  assert.match(html, /Refuser le paiement/);
});
