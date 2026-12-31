import { createServer } from "node:http";
import { createApp } from "./app";
import { env } from "./config/env";
import { logger } from "./config/logger";
import { prisma } from "./infra/db/prisma";
import { redis } from "./infra/redis/redis";
import { closeQueues } from "./infra/queue/queues";
import { createSocketServer } from "./infra/socket/socket";
import { startWorkers, closeWorkers } from "./infra/queue/workers";

async function main(): Promise<void> {
  const app = createApp();
  const httpServer = createServer(app);
  const io = createSocketServer(httpServer);
  startWorkers();

  // Rate-limit store আগেই connect শুরু করে থাকতে পারে
  if (redis.status === "wait") {
    await redis.connect().catch((error: unknown) => {
      logger.warn({ err: error }, "Redis connect failed at startup; health will report degraded");
    });
  }

  httpServer.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, "flybook-backend-v2 listening");
  });

  let shuttingDown = false;
  async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, "Shutting down gracefully");
    io.close();
    httpServer.close(async () => {
      await closeWorkers().catch(() => undefined);
      await closeQueues().catch(() => undefined);
      await prisma.$disconnect().catch(() => undefined);
      redis.disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  }

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((error: unknown) => {
  logger.fatal({ err: error }, "Failed to start server");
  process.exit(1);
});
