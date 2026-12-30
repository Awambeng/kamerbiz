import assert from "node:assert/strict";
import test from "node:test";
import { rememberStore, recentStores, rememberAgent, agentReturn } from "./recentStores.mjs";
const memory = () => {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
};
test("recent public stores stay bounded and never store private order links", () => {
  globalThis.localStorage = memory();
  for (let i = 0; i < 9; i++) rememberStore("Shop " + i, "/store/shop-" + i);
  rememberStore("Private", "/track/private-token");
  rememberStore("External", "https://example.com");
  rememberStore("Shop 4", "/store/shop-4");
  assert.equal(recentStores().length, 6);
  assert.equal(recentStores()[0].path, "/store/shop-4");
  assert.ok(recentStores().every((entry) => entry.path.startsWith("/store/")));
});
test("agent return navigation survives page visits without changing referral attribution", () => {
  globalThis.localStorage = memory();
  rememberAgent("/store/demo", "agent-one");
  assert.equal(agentReturn("/store/demo"), "/agents/agent-one");
  assert.equal(agentReturn("/store/other"), null);
  rememberAgent("/store/demo", "../../external");
  assert.equal(agentReturn("/store/demo"), "/agents/agent-one");
});
test("guest navigation remains usable when storage is disabled or corrupt", () => {
  globalThis.localStorage = {
    getItem() {
      throw new Error("blocked");
    },
    setItem() {
      throw new Error("blocked");
    },
  };
  assert.deepEqual(recentStores(), []);
  assert.doesNotThrow(() => rememberStore("Shop", "/store/demo"));
  assert.equal(agentReturn("/store/demo"), null);
});
