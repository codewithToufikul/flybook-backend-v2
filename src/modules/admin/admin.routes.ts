import { Router } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, requireRole, getAuthUser } from "../../shared/auth/auth-middleware";
import { requirePermission } from "../../shared/auth/permissions";
import { sendSuccess } from "../../shared/utils/response";
import { getRequiredParam } from "../../shared/utils/params";
import { accessUserSchema, reportReviewSchema } from "./admin.schemas";
import * as svc from "./admin.service";

export function createAdminRouter(): Router {
  const router = Router();
  router.use(requireAuth);
  const superAdmin = requireRole("SUPER_ADMIN");
  router.get("/admin/access-users", superAdmin, async (_req, res, next) => {
    try { sendSuccess(res, await svc.listAccessUsers()); } catch (e) { next(e); }
  });
  router.get("/admin/search-users", superAdmin, validate({ query: z.object({ q: z.string().min(1).max(100) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.searchUsers(String(req.query.q))); } catch (e) { next(e); }
  });
  router.post("/admin/access-users", superAdmin, validate({ body: accessUserSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.setAccessUser(getAuthUser(req), req.body)); } catch (e) { next(e); }
  });
  router.delete("/admin/access-users/:id", superAdmin, async (req, res, next) => {
    try { sendSuccess(res, await svc.removeAccessUser(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/admin/reports", requirePermission("reports.review"), validate({ query: z.object({ status: z.enum(["PENDING", "REVIEWED", "ACTIONED", "DISMISSED"]).optional() }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.listReports(req.query.status as string | undefined)); } catch (e) { next(e); }
  });
  router.patch("/admin/reports/:id", requirePermission("reports.review"), validate({ body: reportReviewSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.reviewReport(getAuthUser(req), getRequiredParam(req, "id"), req.body.status)); } catch (e) { next(e); }
  });
  router.post("/admin/users", superAdmin, validate({ body: z.object({
    name: z.string().min(2).max(80),
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(8).max(72),
    role: z.enum(["ADMIN", "SUPER_ADMIN"]).default("ADMIN"),
    adminPermissions: z.array(z.string()).optional(),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createAdminUser(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.patch("/admin/users/:id/suspend", requirePermission("users.moderate"), validate({ body: z.object({ suspend: z.boolean() }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.suspendUser(getAuthUser(req), getRequiredParam(req, "id"), req.body.suspend)); } catch (e) { next(e); }
  });
  router.patch("/admin/users/:id/verified", requirePermission("users.moderate"), validate({ body: z.object({ isVerified: z.boolean() }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.setUserVerified(getAuthUser(req), getRequiredParam(req, "id"), req.body.isVerified)); } catch (e) { next(e); }
  });
  return router;
}
