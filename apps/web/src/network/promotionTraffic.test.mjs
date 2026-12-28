import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { transformWithOxc } from "vite";
const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const source = (await readFile(new URL("./PromotionTraffic.tsx", import.meta.url), "utf8"))
  .replace('import { useState } from "react";', "const useState = value => [value, () => {}];")
  .replace(
    'import { Feedback, useResource } from "./data";',
    'const Feedback = () => null; const useResource = () => ({value: [{day: "2026-12-01", clicks: null}, {day: "2026-12-02", clicks: 0}, {day: "2026-12-03", clicks: 4}]});',
  );
const result = await transformWithOxc(source, "PromotionTraffic.tsx", {
  jsx: { runtime: "automatic" },
});
const code = result.code.replaceAll(
  '"react/jsx-runtime"',
  JSON.stringify(pathToFileURL(require.resolve("react/jsx-runtime")).href),
);
const { default: Traffic } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);
test("daily chart distinguishes missing history from measured zero and exposes accessible values", () => {
  for (const [language, missing] of [
    ["en", /Not fully measured/],
    ["fr", /Mesure incomplète/],
  ]) {
    const html = renderToStaticMarkup(
      React.createElement(Traffic, { language, productId: "product", revision: 0 }),
    );
    assert.match(html, /role="img"/);
    assert.match(html, /stroke-dasharray="3 3"/);
    assert.match(html, missing);
    assert.match(html, /<td>0<\/td>/);
    assert.match(html, /<td>4<\/td>/);
    assert.match(html, /scope="row"/);
  }
});
