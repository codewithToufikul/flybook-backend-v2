import Redis from "ioredis";
import { env } from "../../config/env";
import { logger } from "../../config/logger";

/** সাধারণ cache/rate-limit-এর জন্য Redis client। BullMQ-র জন্য আলাদা connection লাগে (queue.ts)। */
export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: true,
});

redis.on("error", (error) => {
  logger.error({ err: error }, "Redis connection error");
});

export async function checkRedis(): Promise<boolean> {
  const pong = await redis.ping();
  return pong === "PONG";
}
