/** Order হিসাব — সব poisa-তে, server-side। Client-এর পাঠানো দাম কখনো বিশ্বাস নয়। */
export interface OrderLine {
  pricePoisa: number;
  quantity: number;
  coinUsagePercent: number | null;
}
export function maxCoinsForOrder(lines: OrderLine[], defaultPercent: number, coinValuePoisa: number): number {
  let maxValuePoisa = 0;
  for (const line of lines) {
    const percent = line.coinUsagePercent ?? defaultPercent;
    maxValuePoisa += Math.floor((line.pricePoisa * line.quantity * percent) / 100);
  }
  return Math.floor(maxValuePoisa / coinValuePoisa);
}
export function isValidCoinAmount(coins: number, maxCoins: number): boolean {
  return coins >= 0 && coins % 100 === 0 && coins <= maxCoins;
}
export const ORDER_TRANSITIONS: Record<string, string[]> = {
  PENDING: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["READY_TO_SHIP", "CANCELLED"],
  READY_TO_SHIP: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};
export function canTransition(from: string, to: string): boolean {
  return ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}
