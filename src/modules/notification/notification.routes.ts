import { Router } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, getAuthUser } from "../../shared/auth/auth-middleware";
import { sendSuccess } from "../../shared/utils/response";
import { getRequiredParam } from "../../shared/utils/params";
import * as svc from "./notification.service";

export function createNotificationRouter(): Router {
  const router = Router();
  router.use(requireAuth);
  router.get("/notifications", validate({ query: z.object({ limit: z.coerce.number().int().min(1).max(100).default(50) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.listNotifications(getAuthUser(req), Number(req.query.limit ?? 50))); } catch (e) { next(e); }
  });
  router.get("/notifications/unread-count", async (req, res, next) => {
    try { sendSuccess(res, await svc.unreadNotificationCount(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.post("/notifications/read", validate({ body: z.object({ ids: z.array(z.string().min(1)).max(100).optional() }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.markNotificationsRead(getAuthUser(req), req.body.ids)); } catch (e) { next(e); }
  });
  router.delete("/notifications/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteNotification(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  return router;
}
