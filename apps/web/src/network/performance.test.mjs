import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { transformWithOxc } from "vite";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
let rows = [];
const source = (await readFile(new URL("./Performance.tsx", import.meta.url), "utf8"))
  .replace(
    'import { useState, type FormEvent } from "react";',
    "const useState = value => [value, () => {}];",
  )
  .replace(
    'import { Button } from "@/components/ui/button";',
    'const Button = ({variant, ...props}) => globalThis.__promotionReact.createElement("button", props);',
  )
  .replace('import { Input } from "@/components/ui/input";', 'const Input = "input";')
  .replace('import { Label } from "@/components/ui/label";', 'const Label = "label";')
  .replace(
    'import PromotionTraffic from "./PromotionTraffic";',
    "const PromotionTraffic = () => null;",
  )
  .replace('"./promotion.mjs"', JSON.stringify(new URL("./promotion.mjs", import.meta.url).href))
  .replace(
    'import { formatMoney } from "@/lib/utils";',
    'const formatMoney = value => value + " FCFA";',
  )
  .replace('import { Card } from "@/components/ui/card";', 'const Card = "article";')
  .replace(
    'import { Feedback, Pager, selectClass, useResource } from "./data";',
    'const Feedback = () => null; const Pager = () => null; const selectClass = ""; const useResource = path => ({value: path?.includes("promotion-filters") ? {categories: ["Goods"], vendors: [{slug: "example", name: "Example shop"}]} : globalThis.__promotionRows()});',
  )
  .replaceAll("window.location.origin", '"https://kamerbiz.test"');
const result = await transformWithOxc(source, "Performance.tsx", { jsx: { runtime: "automatic" } });
const code = result.code.replaceAll(
  '"react/jsx-runtime"',
  JSON.stringify(pathToFileURL(require.resolve("react/jsx-runtime")).href),
);
const { default: Performance } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);
globalThis.__promotionRows = () => rows;
globalThis.__promotionReact = React;
const product = {
  id: "product-a",
  name: "Basket",
  businessName: "Example shop",
  storeSlug: "example",
  category: "Goods",
  referralUrl: "/api/v1/public/referrals/example",
  available: true,
  attributionDays: 30,
  kind: "PERCENT",
  value: 12.5,
  clicks: 20,
  pending: 50,
  payable: 100,
  paid: 200,
  measuredClicks: 20,
  convertedClicks: 2,
  attributedOrders: 3,
  completedOrders: 2,
  verifiedMerchandise: 1000,
  trafficComparisonReady: true,
  recentClicks: 12,
  previousClicks: 8,
};
function render(language = "en", businessId) {
  return renderToStaticMarkup(React.createElement(Performance, { language, businessId }));
}

test("agents see product URLs, terms, earnings and comparable traffic in both languages", () => {
  rows = [product];
  for (const language of ["en", "fr"]) {
    const html = render(language);
    assert.match(html, /Example shop/);
    assert.match(html, /Goods/);
    assert.match(html, /href="\/store\/example\/p\/product-a"/);
    assert.match(html, /https:\/\/kamerbiz.test\/api\/v1\/public\/referrals\/example/);
    assert.match(html, /30/);
    assert.match(html, /12.5%/);
    assert.match(html, /100 FCFA/);
    assert.match(html, /200 FCFA/);
    assert.match(html, /<dd>12<\/dd>/);
    assert.match(html, /<dd>8<\/dd>/);
    assert.match(html, /<details/);
    assert.match(html, /wa.me/);
    assert.match(html, /50[%\s]/);
    assert.match(html, /name="availability"/);
    assert.match(html, /name="sort"/);
  }
});

test("paused products preserve earnings and immature traffic does not claim a comparison", () => {
  rows = [{ ...product, available: false, trafficComparisonReady: false }];
  const html = render();
  assert.match(html, /Currently unavailable/);
  assert.match(html, /100 FCFA/);
  assert.match(html, /14 complete days/);
  assert.doesNotMatch(html, /Clicks · preceding 7 days/);
  assert.doesNotMatch(html, /wa.me/);
  assert.match(html, /disabled/);
});

test("vendor performance retains metrics without agent sharing controls", () => {
  rows = [product];
  const html = render("en", "business-a");
  assert.match(html, /Agent performance/);
  assert.match(html, /100 FCFA/);
  assert.doesNotMatch(html, /referrals\/example|Attribution window|View product/);
});
