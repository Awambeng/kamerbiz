import { minorUnits } from "../storefront/checkoutAmounts.mjs";

export function refundBalance(total, items, refunds, itemId) {
  const delivery =
    minorUnits(total) - items.reduce((sum, item) => sum + minorUnits(item.total), 0n);
  const item = items.find((row) => row.id === itemId);
  const prior = refunds.filter((row) => row.orderItemId === (itemId || null));
  return {
    delivery,
    amount:
      (item ? minorUnits(item.total) : delivery) -
      prior.reduce((sum, row) => sum + minorUnits(row.amount), 0n),
    quantity: (item?.quantity ?? 0) - prior.reduce((sum, row) => sum + row.returnedQuantity, 0),
  };
}
