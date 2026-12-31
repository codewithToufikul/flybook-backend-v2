/** Browsing reward হিসাব — server-side সময় থেকে, client-এর minutes কখনো নয়। */
export function browsingCoins(elapsedMs: number, coinsPerMinuteX100: number, alreadyToday: number, dailyCap: number): number {
  const minutes = Math.floor(elapsedMs / 60000);
  const earned = Math.floor((minutes * coinsPerMinuteX100) / 100);
  const remaining = Math.max(0, dailyCap - alreadyToday);
  return Math.min(earned, remaining);
}
export function coinValuePoisa(coins: number, coinValuePoisa: number): number {
  return coins * coinValuePoisa;
}
