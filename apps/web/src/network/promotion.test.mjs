import assert from "node:assert/strict";
import test from "node:test";
import { referralUrl, trafficGrowth } from "./promotion.mjs";

test("only same-origin referral routes can be copied and shared", () => {
  const origin = "https://kamerbiz.test";
  assert.equal(
    referralUrl("/api/v1/public/referrals/token", origin),
    origin + "/api/v1/public/referrals/token",
  );
  for (const path of [
    undefined,
    "https://other.test/api/v1/public/referrals/token",
    "javascript:alert(1)",
    "/store/shop",
    "/api/v1/public/referrals/token/extra",
    "/api/v1/public/referrals/token?next=other",
    "/api/v1/public/referrals/token#extra",
  ]) {
    assert.equal(referralUrl(path, origin), null);
  }
});

test("growth handles increases, declines, no traffic and a zero baseline", () => {
  assert.equal(trafficGrowth(12, 8), 0.5);
  assert.equal(trafficGrowth(0, 8), -1);
  assert.equal(trafficGrowth(4, 8), -0.5);
  assert.equal(trafficGrowth(0, 0), 0);
  assert.equal(trafficGrowth(10, 0), null);
});
