import express, { type Express } from "express";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { randomUUID } from "node:crypto";
import { env } from "./config/env";
import { logger } from "./config/logger";
import { apiRateLimit } from "./shared/middleware/rate-limit";
import { errorHandler, notFoundHandler } from "./shared/middleware/error-handler";
import { createHealthRouter } from "./modules/health/health.routes";
import { createAuthRouter } from "./modules/auth/auth.routes";
import { createUsersRouter } from "./modules/users/users.routes";
import { createDevicesRouter } from "./modules/devices/devices.routes";
import { createSocialRouter } from "./modules/social/social.routes";
import { createCommunityRouter } from "./modules/community/community.routes";
import { createChannelRouter } from "./modules/channel/channel.routes";
import { createNewsRouter } from "./modules/news/news.routes";
import { createAdminRouter } from "./modules/admin/admin.routes";
import { createChatRouter } from "./modules/chat/chat.routes";
import { createNotificationRouter } from "./modules/notification/notification.routes";
import { createCallRouter } from "./modules/call/call.routes";
import { createWalletRouter } from "./modules/wallet/wallet.routes";
import { createMarketplaceRouter } from "./modules/marketplace/marketplace.routes";
import { createPaymentRouter } from "./modules/payment/payment.routes";
import { createBooksRouter } from "./modules/books/books.routes";
import { createUploadRouter } from "./modules/upload/upload.routes";
import { createLearningRouter } from "./modules/learning/learning.routes";
import { createJobsRouter } from "./modules/jobs/jobs.routes";
import { createHospitalRouter } from "./modules/hospital/hospital.routes";
import { createAiRouter } from "./modules/ai/ai.routes";
import { createLegacyRouter } from "./modules/legacy/legacy.routes";
import type { HealthCheckers } from "./modules/health/health.service";
import { sendSuccess } from "./shared/utils/response";

export interface AppOptions {
  healthCheckers?: HealthCheckers;
}

export function createApp(options: AppOptions = {}): Express {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        // Mobile app / curl-এর origin থাকে না; browser-এর জন্য whitelist
        if (!origin || env.CORS_ORIGINS.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error("Origin not allowed by CORS"));
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));
  app.use(
    pinoHttp({
      logger,
      genReqId: () => randomUUID(),
      autoLogging: { ignore: (req) => req.url === "/api/v2/health" },
    }),
  );
  app.use("/api", apiRateLimit);

  app.get("/", (_req, res) => {
    sendSuccess(res, { name: "flybook-backend-v2", version: "0.1.0", phase: 24 });
  });
  app.use("/api/v2/health", createHealthRouter(options.healthCheckers));

  app.use("/api/v2/auth", createAuthRouter());
  app.use("/api/v2", createSocialRouter());
  app.use("/api/v2/users", createUsersRouter());
  app.use("/api/v2/devices", createDevicesRouter());
  app.use("/api/v2", createCommunityRouter());
  app.use("/api/v2", createChannelRouter());
  app.use("/api/v2", createNewsRouter());
  app.use("/api/v2", createAdminRouter());
  app.use("/api/v2", createChatRouter());
  app.use("/api/v2", createNotificationRouter());
  app.use("/api/v2", createCallRouter());
  app.use("/api/v2", createWalletRouter());
  app.use("/api/v2", createMarketplaceRouter());
  app.use("/api/v2", createPaymentRouter());
  app.use("/api/v2", createBooksRouter());
  app.use("/api/v2", createUploadRouter());
  app.use("/api/v2", createLearningRouter());
  app.use("/api/v2", createJobsRouter());
  app.use("/api/v2", createHospitalRouter());
  app.use("/api/v2", createAiRouter());
  app.use(createLegacyRouter());
  // পরের phase: wallet, marketplace ...

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
