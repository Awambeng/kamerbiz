import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { transformWithOxc } from "vite";
const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
async function render(verified, language) {
  let source = await readFile(new URL("./VerificationBadge.tsx", import.meta.url), "utf8");
  source = source
    .replace(
      '"../network/request.mjs"',
      JSON.stringify(new URL("../network/request.mjs", import.meta.url).href),
    )
    .replace(
      /import \{ useEffect, useState \} from "react";/,
      "const useEffect = () => {}; const useState = () => [globalThis.__verificationBadge, () => {}];",
    )
    .replace(/import \{ ShieldCheck \} from "lucide-react";/, "const ShieldCheck = () => null;");
  const compiled = await transformWithOxc(source, "VerificationBadge.tsx", {
    jsx: { runtime: "automatic" },
  });
  const code = compiled.code.replaceAll(
    '"react/jsx-runtime"',
    JSON.stringify(pathToFileURL(require.resolve("react/jsx-runtime")).href),
  );
  const module = await import(
    "data:text/javascript;base64," + Buffer.from(code).toString("base64")
  );
  globalThis.__verificationBadge = verified;
  return renderToStaticMarkup(
    React.createElement(module.PublicVerificationBadge, { slug: "synthetic", language }),
  );
}
test("unverified shops receive no public trust badge", async () => {
  assert.equal(await render(false, "en"), "");
});
test("verified badge explains document review and its limits in both languages", async () => {
  const en = await render(true, "en"),
    fr = await render(true, "fr");
  assert.match(en, /Owner and shop verified/);
  assert.match(en, /does not guarantee products, payments or delivery/);
  assert.match(fr, /Propriétaire et boutique vérifiés/);
  assert.match(fr, /ne garantit pas les produits, les paiements ni la livraison/);
  assert.doesNotMatch(en, /ID_FRONT|ownerId|legalName|encrypted_bytes/);
});
