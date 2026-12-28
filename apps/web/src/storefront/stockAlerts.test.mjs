import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { transformWithOxc } from "vite";
const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
let sequence = 0;
async function load(file, language = "en", states = []) {
  let index = 0;
  globalThis.__stockMocks = {
    React,
    language,
    useState(initial) {
      return [index < states.length ? states[index++] : initial, () => {}];
    },
  };
  globalThis.window = { location: { pathname: "/stock-alerts/synthetic" } };
  const source = (await readFile(new URL(file, import.meta.url), "utf8"))
    .replace(
      /import \{[^}]*\} from "react";/,
      "const {useState}=globalThis.__stockMocks; const useEffect=()=>{};",
    )
    .replace(
      /import \{ useLanguage \} from "@\/lib\/language";/,
      "const useLanguage=()=>[globalThis.__stockMocks.language,()=>{}];",
    )
    .replace(
      /import \{ request \} from "@\/network\/request.mjs";/,
      'const request=()=>{throw new Error("No request during render");};',
    )
    .replace(
      /import \{ Button \} from "@\/components\/ui\/button";/,
      'const Button=({variant,asChild,...props})=>globalThis.__stockMocks.React.createElement("button",props);',
    )
    .replace(
      /import \{ (Input|Label|Card) \} from "@\/components\/ui\/[^\"]+";/g,
      (_, name) => `const ${name}="${{ Input: "input", Label: "label", Card: "article" }[name]}";`,
    )
    .replace(/import \{ Logo \} from "@\/components\/brand\/logo";/, 'const Logo=()=>"KamerBiz";')
    .replace(
      /import \{ ThemeToggle \} from "@\/components\/theme-toggle";/,
      "const ThemeToggle=()=>null;",
    );
  const compiled = await transformWithOxc(source, file, { jsx: { runtime: "automatic" } });
  const code = compiled.code.replaceAll(
    '"react/jsx-runtime"',
    JSON.stringify(pathToFileURL(require.resolve("react/jsx-runtime")).href),
  );
  return (
    await import(
      "data:text/javascript;base64," + Buffer.from(code + "\n//" + sequence++).toString("base64")
    )
  ).default;
}
test("guest alert form requires email and explicit consent in both languages", async () => {
  for (const language of ["en", "fr"]) {
    const Form = await load("./StockAlertForm.tsx", language);
    const html = renderToStaticMarkup(
      React.createElement(Form, { slug: "shop", productId: "product", language }),
    );
    assert.match(html, /type="email"/);
    assert.match(html, /name="consent"/);
    assert.match(html, /type="checkbox" required/);
    assert.doesNotMatch(html, /checked=/);
    assert.doesNotMatch(html, /Sign in|Se connecter/);
  }
});
test("management page offers explicit confirmation, and stops offering it after activation or cancellation", async () => {
  for (const [status, canConfirm] of [
    ["PENDING", true],
    ["ACTIVE", false],
    ["CANCELLED", false],
  ]) {
    const Page = await load("./StockAlertPage.tsx", "en", [
      {
        status,
        canConfirm,
        productName: "Basket",
        storeName: "Shop",
        productUrl: "/store/shop/p/00000000-0000-0000-0000-000000000001",
      },
      false,
      false,
      "",
      0,
    ]);
    const html = renderToStaticMarkup(React.createElement(Page));
    assert.equal(html.includes(">Confirm alert<"), canConfirm);
    assert.equal(html.includes(">Unsubscribe<"), status !== "CANCELLED");
    assert.match(html, /Basket/);
    assert.doesNotMatch(html, /recipient@example/);
  }
});
