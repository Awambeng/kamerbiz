export function refundBalance(
  total: number | string,
  items: { id: string; total: number | string; quantity: number }[],
  refunds: { orderItemId: string | null; amount: number | string; returnedQuantity: number }[],
  itemId: string,
): { delivery: bigint; amount: bigint; quantity: number };
