/** EPS status response থেকে সফল কিনা — শুধু স্পষ্ট Success/Completed। */
export function isEpsSuccess(data: Record<string, unknown> | null | undefined): boolean {
  if (!data) return false;
  const status = String(data.Status ?? data.status ?? "").toLowerCase();
  return status === "success" || status === "completed";
}

/** EPS response-এ amount থাকলে poisa-তে রূপান্তর; না থাকলে null। */
export function epsAmountPoisa(data: Record<string, unknown> | null | undefined): number | null {
  if (!data) return null;
  const raw = data.TotalAmount ?? data.totalAmount ?? data.Amount ?? data.amount;
  if (raw === undefined || raw === null) return null;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 100);
}

export function newMerchantTransactionId(now = Date.now(), random = Math.random()): string {
  return `FB${now}${Math.floor(random * 9000 + 1000)}`;
}
