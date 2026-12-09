import assert from "node:assert/strict";
import test from "node:test";
import { minorUnits, decimalAmount, displayAmount } from "./checkoutAmounts.mjs";
test("checkout preserves cents and quantities exactly through the API decimal representation", () => {
  const total = minorUnits(0.29) * 3n + minorUnits("12.10");
  assert.equal(decimalAmount(total), "12.97");
  assert.equal(displayAmount(total), "12,97 FCFA");
  assert.equal(displayAmount(minorUnits(100000)), "100 000 FCFA");
});
test("maximum catalogue prices and aggregated quantities preserve every decimal place", () => {
  const total = minorUnits("999999999999.99") * 100n * 50n;
  assert.equal(decimalAmount(total), "4999999999999950.00");
  assert.equal(displayAmount(total), "4 999 999 999 999 950 FCFA");
});
test("invalid catalogue decimals fail validation", () => {
  for (const input of [-1, "NaN", "12.345", "1e3", ""])
    assert.throws(() => minorUnits(input), RangeError);
});
