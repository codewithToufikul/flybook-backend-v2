
export interface HealthStatus {
  status: "ok" | "degraded";
  uptimeSeconds: number;
  timestamp: string;
  checks: {
    database: "ok" | "error";
    redis: "ok" | "error";
  };
}

export interface HealthCheckers {
  database: () => Promise<boolean>;
  redis: () => Promise<boolean>;
}

// Lazy import: app/test যেন DB client তৈরি হওয়ার আগেই load হতে পারে
const defaultCheckers: HealthCheckers = {
  database: async () => (await import("../../infra/db/prisma")).checkDatabase(),
  redis: async () => (await import("../../infra/redis/redis")).checkRedis(),
};

export async function getHealth(
  checkers: HealthCheckers = defaultCheckers,
): Promise<HealthStatus> {
  const [database, redis] = await Promise.allSettled([
    checkers.database(),
    checkers.redis(),
  ]);
  const databaseOk = database.status === "fulfilled" && database.value;
  const redisOk = redis.status === "fulfilled" && redis.value;
  return {
    status: databaseOk && redisOk ? "ok" : "degraded",
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    checks: {
      database: databaseOk ? "ok" : "error",
      redis: redisOk ? "ok" : "error",
    },
  };
}
