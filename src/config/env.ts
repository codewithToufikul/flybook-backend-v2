import { config as loadDotenv } from "dotenv";
loadDotenv();
loadDotenv({ path: ".env.credentials" });
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:5173")
    .transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  JWT_ACCESS_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(86400).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  OTP_TTL_MINUTES: z.coerce.number().int().min(1).max(60).default(10),
  OTP_DELIVERY: z.enum(["console", "disabled", "email", "sms"]).default("console"),
  // MimSMS (optional — না থাকলে SMS OTP বন্ধ)
  MIMSMS_API_KEY: z.string().optional(),
  MIMSMS_SENDER_ID: z.string().optional(),
  MIMSMS_BASE_URL: z.string().url().default("https://api.mimsms.com"),
  AGORA_APP_ID: z.string().optional(),
  AGORA_APP_CERTIFICATE: z.string().optional(),
  ONESIGNAL_APP_ID: z.string().optional(),
  ONESIGNAL_API_KEY: z.string().optional(),
  ONESIGNAL_CALL_CHANNEL_ID: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  // Wallet economics — Phase 0 সিদ্ধান্ত: config, hardcode নয়। Launch-এর আগে review বাধ্যতামূলক।
  COIN_VALUE_POISA: z.coerce.number().int().positive().default(5),
  BROWSING_COINS_PER_MINUTE_X100: z.coerce.number().int().nonnegative().default(160),
  BROWSING_DAILY_COIN_CAP: z.coerce.number().int().nonnegative().default(500),
  ORDER_COIN_CAP_PERCENT: z.coerce.number().int().min(0).max(100).default(30),
  MIN_WITHDRAW_POISA: z.coerce.number().int().positive().default(1000),
  DELIVERY_CHARGE_POISA: z.coerce.number().int().nonnegative().default(8000),
  SELLER_COMMISSION_PERCENT: z.coerce.number().int().min(0).max(100).default(0),
  // EPS payment (optional — না থাকলে payment বন্ধ, বাকি সব চলে)
  EPS_STORE_ID: z.string().optional(),
  EPS_USER_NAME: z.string().optional(),
  EPS_PASSWORD: z.string().optional(),
  EPS_HASH_KEY: z.string().optional(),
  EPS_IS_SANDBOX: z.coerce.boolean().default(true),
  EPS_BASE_URL: z.string().url().optional(),
  PUBLIC_CALLBACK_BASE_URL: z.string().url().optional(),
  // S3 upload (optional — না থাকলে upload বন্ধ)
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  AWS_REGION: z.string().default("ap-southeast-1"),
  AWS_S3_BUCKET_NAME: z.string().optional(),
  // AI assistant (optional — Gemini key দিলে চালু)
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-2.0-flash"),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
});

export type Env = z.infer<typeof envSchema>;

// Production-এ OTP console-এ ছাপানো যাবে না
const refinedEnvSchema = envSchema.refine(
  (value) => !(value.NODE_ENV === "production" && value.OTP_DELIVERY === "console"),
  { message: "OTP_DELIVERY=console is not allowed in production" },
);

/** Env ভুল থাকলে server চালুই হবে না — fail fast, চুপচাপ ভুল চলার চেয়ে ভালো। */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = refinedEnvSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment variables — ${issues}`);
  }
  return parsed.data;
}

export const env = loadEnv();
