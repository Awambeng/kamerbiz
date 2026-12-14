import assert from "node:assert/strict";
import test from "node:test";
import { refundBalance } from "./refundAmounts.mjs";
import { decimalAmount } from "../storefront/checkoutAmounts.mjs";

test("fractional item sums do not invent a delivery charge or a negative refund balance", () => {
  const items = [
    { id: "a", total: 0.1, quantity: 1 },
    { id: "b", total: 0.2, quantity: 1 },
  ];
  assert.equal(refundBalance(0.3, items, [], "a").delivery, 0n);
  const balance = refundBalance(
    0.3,
    items,
    [{ orderItemId: "a", amount: 0.1, returnedQuantity: 1 }],
    "a",
  );
  assert.equal(balance.amount, 0n);
  assert.equal(balance.quantity, 0);
});

test("partial refunds and returned quantities use independent exact remaining limits", () => {
  const balance = refundBalance(
    100.87,
    [{ id: "a", total: 0.87, quantity: 3 }],
    [
      { orderItemId: "a", amount: 0.29, returnedQuantity: 1 },
      { orderItemId: null, amount: 50, returnedQuantity: 0 },
    ],
    "a",
  );
  assert.equal(decimalAmount(balance.delivery), "100.00");
  assert.equal(decimalAmount(balance.amount), "0.58");
  assert.equal(balance.quantity, 2);
});

test("delivery refunds exclude merchandise allocations", () => {
  const balance = refundBalance(
    0.35,
    [{ id: "a", total: 0.3, quantity: 1 }],
    [
      { orderItemId: "a", amount: 0.1, returnedQuantity: 0 },
      { orderItemId: null, amount: 0.02, returnedQuantity: 0 },
    ],
    "",
  );
  assert.equal(decimalAmount(balance.amount), "0.03");
  assert.equal(balance.quantity, 0);
});

test("a fully refunded item can still have a stock-only return", () => {
  const balance = refundBalance(
    "2.46",
    [{ id: "a", total: "2.46", quantity: 2 }],
    [{ orderItemId: "a", amount: "2.46", returnedQuantity: 1 }],
    "a",
  );
  assert.equal(balance.amount, 0n);
  assert.equal(balance.quantity, 1);
});
