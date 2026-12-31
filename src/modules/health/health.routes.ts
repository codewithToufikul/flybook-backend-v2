import { Router } from "express";
import { getHealth, type HealthCheckers } from "./health.service";
import { sendSuccess } from "../../shared/utils/response";

export function createHealthRouter(checkers?: HealthCheckers): Router {
  const router = Router();

  router.get("/", async (_req, res, next) => {
    try {
      const health = await getHealth(checkers);
      sendSuccess(res, health, health.status === "ok" ? 200 : 503);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
