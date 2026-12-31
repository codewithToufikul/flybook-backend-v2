import { rateLimit } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { redis } from "../../infra/redis/redis";

function redisStore(prefix: string): RedisStore {
  return new RedisStore({
    prefix,
    sendCommand: (...args: string[]) =>
      redis.call(args[0] as string, ...args.slice(1)) as Promise<never>,
  });
}

const message = {
  success: false,
  error: { code: "RATE_LIMITED", message: "Too many attempts, please try again later" },
};

/** Login/register — প্রতি IP-তে 15 মিনিটে 20 বার */
export const authRateLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  store: redisStore("rl:auth:"),
  message,
});

/** OTP পাঠানো/যাচাই — আরও কড়া: 15 মিনিটে 10 বার */
export const otpRateLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  store: redisStore("rl:otp:"),
  message,
});
