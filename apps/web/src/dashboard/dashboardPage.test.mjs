import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";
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
  Input: passthrough("input"),
  Label: passthrough("label"),
  Badge: passthrough("span"),
  Card: passthrough(),
  CardContent: passthrough(),
  CardHeader: passthrough(),
  CardTitle: passthrough("h3"),
  CardFooter: passthrough(),
  EmptyState: ({ title, description, action }) =>
    React.createElement("div", null, title, description, action),
  StatusBadge: ({ label }) => React.createElement("span", null, label),
};

const icons = new Proxy({}, { get: () => () => React.createElement("span") });

function mockReact(stateValues) {
  let index = 0;
  return {
    createElement: React.createElement,
    useState(initialValue) {
      const current = index++;
      return [current < stateValues.length ? stateValues[current] : initialValue, () => {}];
    },
    useEffect() {},
    useCallback(callback) {
      return callback;
    },
  };
}

async function loadDashboard(stateValues) {
  const path = "../dashboard/DashboardPage.tsx";
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const transformed = source
    .replace(
      /import \{ useCallback, useEffect, useState \} from "react";/,
      "const { useCallback, useEffect, useState } = globalThis.__dashboardMocks.React;",
    )
    .replace(
      /import \{ useApi \} from "\.\.\/auth\/api";/,
      "const { useApi } = globalThis.__dashboardMocks;",
    )
    .replace(/import "\.\/dashboard\.css";/, "")
    .replace(
      /import \{([^;]*?)\} from "[^"]*components\/ui\/[^"]+";/g,
      (_, names) => `const {${names}} = globalThis.__dashboardMocks.UI;`,
    )
    .replace(
      /import \{([^;]*?)\} from "lucide-react";/g,
      (_, names) => `const {${names}} = globalThis.__dashboardMocks.Icons;`,
    );

  globalThis.__dashboardMocks = {
    React: mockReact(stateValues),
    UI: ui,
    Icons: icons,
    useApi: () => async () => ({ ok: true, json: async () => [] }),
  };
  const compiled = await transformWithOxc(transformed, path, { jsx: { runtime: "automatic" } });
  const code = compiled.code.replaceAll('"react/jsx-runtime"', JSON.stringify(jsxRuntimeUrl));
  const encoded = Buffer.from(`${code}\n// dashboard module ${moduleSequence++}`).toString(
    "base64",
  );
  return (await import(`data:text/javascript;base64,${encoded}`)).default;
}

const emptyOverview = {
  newOrders: 0,
  activeOrders: 0,
  pendingPayments: 0,
  inventoryAlerts: 0,
  periodSales: 0,
  recentOrders: [],
  attentionProducts: [],
};

const props = { businessId: "business-a", language: "en", onNavigate() {} };

test("dashboard shows a loading state before its data is ready", async () => {
  const DashboardPage = await loadDashboard([null, true, false]);
  const html = renderToStaticMarkup(React.createElement(DashboardPage, props));
  assert.match(html, /Loading your business overview/);
});

test("dashboard separates verified sales from submitted payment evidence", async () => {
  const now = new Date().toISOString();
  const DashboardPage = await loadDashboard([
    {
      ...emptyOverview,
      newOrders: 1,
      activeOrders: 1,
      pendingPayments: 1,
      inventoryAlerts: 2,
      periodSales: 12000,
      recentOrders: [
        {
          id: "verified-order",
          reference: "KB-VERIFIED",
          status: "ACCEPTED",
          fulfilmentStatus: "PREPARING",
          paymentStatus: "VERIFIED",
          total: 12000,
          createdAt: now,
        },
        {
          id: "unverified-order",
          reference: "KB-UNVERIFIED",
          status: "NEW",
          fulfilmentStatus: "NOT_ARRANGED",
          paymentStatus: "SUBMITTED",
          total: 50000,
          createdAt: now,
        },
      ],
      attentionProducts: [
        { id: "empty", name: "Out of stock item", stockQuantity: 0 },
        { id: "low", name: "Low stock item", stockQuantity: 3 },
      ],
    },
    false,
    false,
  ]);
  const html = renderToStaticMarkup(React.createElement(DashboardPage, props));

  assert.match(html, /12[\s\u202f]000 FCFA/);
  assert.doesNotMatch(html, /62[\s\u202f]000 FCFA/);
  assert.match(html, /KB-VERIFIED/);
  assert.match(html, /KB-UNVERIFIED/);
  assert.match(html, /Low stock item/);
  assert.match(html, /Out of stock item/);
  assert.doesNotMatch(html, /Archived item/);
  assert.match(html, /Payments to review/);
});

test("dashboard renders its API error state", async () => {
  const DashboardPage = await loadDashboard([null, false, true]);
  const html = renderToStaticMarkup(React.createElement(DashboardPage, props));
  assert.match(html, /could not load your business overview/i);
  assert.match(html, /Try again/);
});

test("dashboard renders empty order and inventory states", async () => {
  const DashboardPage = await loadDashboard([emptyOverview, false, false]);
  const html = renderToStaticMarkup(React.createElement(DashboardPage, props));
  assert.match(html, /No orders yet/);
  assert.match(html, /healthy stock levels/);
});

test("dashboard excludes verified orders older than 30 days and counts stock alerts", async () => {
  const now = Date.now();
  const DashboardPage = await loadDashboard([
    {
      ...emptyOverview,
      inventoryAlerts: 3,
      periodSales: 12500.5,
      recentOrders: [
        {
          id: "recent",
          reference: "KB-RECENT",
          status: "COMPLETED",
          fulfilmentStatus: "DELIVERED",
          paymentStatus: "VERIFIED",
          total: 12500.5,
          createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(),
        },
        {
          id: "old",
          reference: "KB-OLD",
          status: "COMPLETED",
          fulfilmentStatus: "DELIVERED",
          paymentStatus: "VERIFIED",
          total: 90000,
          createdAt: new Date(now - 31 * 24 * 60 * 60 * 1000).toISOString(),
        },
      ],
      attentionProducts: [
        { id: "empty-one", name: "Empty one", stockQuantity: 0 },
        { id: "low-two", name: "Low two", stockQuantity: 1 },
        { id: "low-one", name: "Low one", stockQuantity: 5 },
      ],
    },
    false,
    false,
  ]);
  const html = renderToStaticMarkup(React.createElement(DashboardPage, props));
  assert.match(html, /12\s*500,5 FCFA/);
  assert.doesNotMatch(html, /102\s*500,5 FCFA/);
  assert.match(html, /<strong[^>]*>3<\/strong>/);
  assert.match(html, /Low one/);
  assert.match(html, /Low two/);
  assert.match(html, /Empty one/);
  assert.doesNotMatch(html, /Healthy/);
  assert.doesNotMatch(html, /Archived empty/);
});
