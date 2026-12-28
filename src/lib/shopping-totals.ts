export interface PricedItem {
  price: number | null;
  bought: boolean;
}

/** Estimated price totals: what is left to buy and what is already bought. Items without a price count as 0. */
export function shoppingTotals(items: PricedItem[]): { remaining: number; bought: number } {
  let remaining = 0;
  let bought = 0;
  for (const item of items) {
    const price = item.price ?? 0;
    if (item.bought) bought += price;
    else remaining += price;
  }
  return { remaining, bought };
}

export function formatKr(amount: number): string {
  return `${new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 0 }).format(amount)} kr`;
}
