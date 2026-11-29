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
    .replace(/import "\.\/dashboard\.css";/, "");

  globalThis.__dashboardMocks = {
    React: mockReact(stateValues),
    useApi: () => async () => ({ ok: true, json: async () => [] }),
  };
  const compiled = await transformWithOxc(transformed, path, { jsx: { runtime: "automatic" } });
  const code = compiled.code.replaceAll('"react/jsx-runtime"', JSON.stringify(jsxRuntimeUrl));
  const encoded = Buffer.from(`${code}\n// dashboard module ${moduleSequence++}`).toString(
    "base64",
  );
  return (await import(`data:text/javascript;base64,${encoded}`)).default;
}

const props = { businessId: "business-a", language: "en", onNavigate() {} };

test("dashboard shows a loading state before its data is ready", async () => {
  const DashboardPage = await loadDashboard([[], [], [], true, ""]);
  const html = renderToStaticMarkup(React.createElement(DashboardPage, props));
  assert.match(html, /Loading your business overview/);
});

test("dashboard separates verified sales from submitted payment evidence", async () => {
  const now = new Date().toISOString();
  const DashboardPage = await loadDashboard([
    [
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
    [
      {
        id: "payment-1",
        orderReference: "KB-UNVERIFIED",
        status: "SUBMITTED",
        amount: 50000,
      },
    ],
    [
      { id: "low", name: "Low stock item", stockQuantity: 3, archived: false },
      { id: "empty", name: "Out of stock item", stockQuantity: 0, archived: false },
      { id: "archived", name: "Archived item", stockQuantity: 0, archived: true },
    ],
    false,
    "",
  ]);
  const html = renderToStaticMarkup(React.createElement(DashboardPage, props));

  assert.match(html, /12,000 FCFA/);
  assert.doesNotMatch(html, /62,000 FCFA/);
  assert.match(html, /KB-VERIFIED/);
  assert.match(html, /KB-UNVERIFIED/);
  assert.match(html, /Low stock item/);
  assert.match(html, /Out of stock item/);
  assert.doesNotMatch(html, /Archived item/);
  assert.match(html, /Payments to review/);
});
