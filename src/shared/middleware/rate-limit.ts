import { rateLimit } from "express-rate-limit";

/**
 * সাধারণ API rate limit। Auth/OTP-র জন্য Phase 2-তে আরও কড়া,
 * Redis-backed limiter আসবে (একাধিক server instance-এও কাজ করবে)।
 */
export const apiRateLimit = rateLimit({
  windowMs: 60_000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: "RATE_LIMITED", message: "Too many requests, please try again later" },
  },
});
