import { createHmac } from "node:crypto";
import { env } from "../../config/env";
import { AppError } from "../../shared/errors/AppError";

/**
 * EPS payment gateway client।
 * Credential শুধু env থেকে — code-এ কোনো fallback নেই (পুরনো code-এ ছিল, সেটাই বিপদ ছিল)।
 */
export function epsConfigured(): boolean {
  return Boolean(env.EPS_STORE_ID && env.EPS_USER_NAME && env.EPS_PASSWORD && env.EPS_HASH_KEY);
}

function baseUrl(): string {
  if (env.EPS_BASE_URL) return env.EPS_BASE_URL.replace(/\/$/, "");
  return env.EPS_IS_SANDBOX ? "https://sandboxpgapi.eps.com.bd" : "https://pgapi.eps.com.bd";
}

function xHash(data: string): string {
  return createHmac("sha512", Buffer.from(env.EPS_HASH_KEY ?? "", "utf8"))
    .update(data, "utf8")
    .digest("base64");
}

let cachedToken: string | null = null;
let tokenExpiry = 0;

async function getToken(force = false): Promise<string> {
  if (!force && cachedToken && Date.now() < tokenExpiry) return cachedToken;
  const response = await fetch(`${baseUrl()}/v1/Auth/GetToken`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-hash": xHash(env.EPS_USER_NAME ?? "") },
    body: JSON.stringify({ userName: env.EPS_USER_NAME, password: env.EPS_PASSWORD }),
    signal: AbortSignal.timeout(15000),
  });
  const data = (await response.json().catch(() => null)) as { token?: string; expireDate?: string } | null;
  if (!response.ok || !data?.token) throw new AppError(502, "EPS_GATEWAY_ERROR", "EPS token পাওয়া যায়নি");
  cachedToken = data.token;
  const exp = data.expireDate ? new Date(data.expireDate).getTime() : Date.now() + 55 * 60 * 1000;
  tokenExpiry = exp - 5 * 60 * 1000;
  return cachedToken;
}

export interface EpsInitParams {
  merchantTransactionId: string;
  customerOrderId: string;
  amountPoisa: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  customerCity: string;
  productName: string;
}

export async function epsInitialize(params: EpsInitParams): Promise<{ redirectUrl: string; providerTransactionId?: string }> {
  if (!epsConfigured()) throw new AppError(503, "PAYMENT_NOT_CONFIGURED", "Online payment এখনো চালু হয়নি");
  const callbackBase = (env.PUBLIC_CALLBACK_BASE_URL ?? "http://localhost:4000").replace(/\/$/, "");
  const callback = `${callbackBase}/api/v2/payments/callback?merchantTransactionId=${params.merchantTransactionId}`;
  const amountBdt = params.amountPoisa / 100;
  const payload = {
    storeId: env.EPS_STORE_ID,
    merchantTransactionId: params.merchantTransactionId,
    CustomerOrderId: params.customerOrderId,
    transactionTypeId: 1,
    financialEntityId: 0,
    transitionStatusId: 0,
    totalAmount: amountBdt,
    ipAddress: "127.0.0.1",
    version: "1",
    successUrl: callback,
    failUrl: `${callback}&result=failed`,
    cancelUrl: `${callback}&result=cancelled`,
    customerName: params.customerName,
    customerEmail: params.customerEmail,
    CustomerAddress: params.customerAddress,
    CustomerAddress2: "",
    CustomerCity: params.customerCity,
    CustomerState: params.customerCity,
    CustomerPostcode: "1200",
    CustomerCountry: "BD",
    CustomerPhone: params.customerPhone,
    ShipmentName: params.customerName,
    ShipmentAddress: params.customerAddress,
    ShipmentAddress2: "",
    ShipmentCity: params.customerCity,
    ShipmentState: params.customerCity,
    ShipmentPostcode: "1200",
    ShipmentCountry: "BD",
    ValueA: "", ValueB: "", ValueC: "", ValueD: "",
    ShippingMethod: "Standard",
    NoOfItem: "1",
    ProductName: params.productName,
    ProductProfile: "general",
    ProductCategory: "Marketplace",
    ProductList: [{
      ProductName: params.productName,
      NoOfItem: "1",
      ProductProfile: "general",
      ProductCategory: "Marketplace",
      ProductPrice: String(amountBdt),
    }],
  };
  const send = async (token: string) =>
    fetch(`${baseUrl()}/v1/EPSEngine/InitializeEPS`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "x-hash": xHash(params.merchantTransactionId),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });
  let response = await send(await getToken());
  if (response.status === 401) response = await send(await getToken(true));
  const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  const redirectUrl = (data?.RedirectURL ?? data?.redirectURL) as string | undefined;
  if (!response.ok || !redirectUrl) {
    throw new AppError(502, "EPS_GATEWAY_ERROR", "EPS payment শুরু করা যায়নি");
  }
  const providerTransactionId = (data?.TransactionId ?? data?.transactionId) as string | undefined;
  return providerTransactionId ? { redirectUrl, providerTransactionId: String(providerTransactionId) } : { redirectUrl };
}

export async function epsCheckStatus(merchantTransactionId: string): Promise<Record<string, unknown> | null> {
  if (!epsConfigured()) throw new AppError(503, "PAYMENT_NOT_CONFIGURED", "Online payment এখনো চালু হয়নি");
  const send = async (token: string) =>
    fetch(`${baseUrl()}/v1/EPSEngine/CheckMerchantTransactionStatus?merchantTransactionId=${encodeURIComponent(merchantTransactionId)}`, {
      headers: { Authorization: `Bearer ${token}`, "x-hash": xHash(merchantTransactionId) },
      signal: AbortSignal.timeout(15000),
    });
  let response = await send(await getToken());
  if (response.status === 401) response = await send(await getToken(true));
  if (!response.ok) return null;
  return (await response.json().catch(() => null)) as Record<string, unknown> | null;
}
