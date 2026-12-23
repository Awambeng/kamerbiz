import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { transformWithOxc } from "vite";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const source = (await readFile(new URL("./data.tsx", import.meta.url), "utf8"))
  .replace(/import \{ useEffect, useState \} from "react";/, "")
  .replace(/import \{ useApi \} from "@\/auth\/api";/, "")
  .replace(/import \{ Button \} from "@\/components\/ui\/button";/, 'const Button = "button";')
  .replace('"./request.mjs"', JSON.stringify(new URL("./request.mjs", import.meta.url).href));
const compiled = await transformWithOxc(source, "data.tsx", { jsx: { runtime: "automatic" } });
const code = compiled.code.replaceAll(
  '"react/jsx-runtime"',
  JSON.stringify(pathToFileURL(require.resolve("react/jsx-runtime")).href),
);
const { Feedback } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

test("shared feedback renders recovery guidance and a manual refresh in both languages", () => {
  for (const [language, timeout, offline, session, refresh] of [
    ["en", /taking too long/, /Connection interrupted/, /Sign in again/, /Refresh/],
    ["fr", /trop de temps/, /Connexion interrompue/, /Reconnectez-vous/, /Actualiser/],
  ]) {
    for (const [status, expected] of [
      [-1, timeout],
      [0, offline],
      [401, session],
    ]) {
      const html = renderToStaticMarkup(
        React.createElement(Feedback, { language, status, retry() {} }),
      );
      assert.match(html, /role="alert"/);
      assert.match(html, expected);
      assert.match(html, refresh);
      assert.match(html, /saved before|enregistrées? avant/);
    }
  }
});

test("permission, validation and conflict messages remain distinct from network failures", () => {
  for (const [status, expected] of [
    [403, /permission/],
    [400, /Check the values/],
    [409, /record changed/],
  ]) {
    const html = renderToStaticMarkup(React.createElement(Feedback, { language: "en", status }));
    assert.match(html, expected);
    assert.doesNotMatch(html, /Connection interrupted|Sign in again/);
  }
});
