import { Router } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, getAuthUser } from "../../shared/auth/auth-middleware";
import { requirePermission } from "../../shared/auth/permissions";
import { sendSuccess } from "../../shared/utils/response";
import { getRequiredParam } from "../../shared/utils/params";
import { articleSchema, portalSchema, reorderSchema, updateArticleSchema, updatePortalSchema } from "./news.schemas";
import * as svc from "./news.service";

export function createNewsRouter(): Router {
  const router = Router();
  router.use(requireAuth);
  const manage = requirePermission("news.manage");
  router.get("/news-portals", async (_req, res, next) => {
    try { sendSuccess(res, await svc.listPortals()); } catch (e) { next(e); }
  });
  router.get("/admin/news-portals", manage, async (_req, res, next) => {
    try { sendSuccess(res, await svc.listPortalsAdmin()); } catch (e) { next(e); }
  });
  router.post("/admin/news-portals", manage, validate({ body: portalSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createPortal(req.body), 201); } catch (e) { next(e); }
  });
  router.put("/admin/news-portals/reorder", manage, validate({ body: reorderSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.reorderPortals(req.body.orderedIds)); } catch (e) { next(e); }
  });
  router.patch("/admin/news-portals/:id", manage, validate({ body: updatePortalSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updatePortal(getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/admin/news-portals/:id", manage, async (req, res, next) => {
    try { sendSuccess(res, await svc.deletePortal(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/news-articles", validate({ query: z.object({ category: z.string().max(60).optional() }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.listArticles(req.query.category as string | undefined)); } catch (e) { next(e); }
  });
  router.get("/news-articles/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.getArticle(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/admin/news-articles", manage, async (_req, res, next) => {
    try { sendSuccess(res, await svc.listArticlesAdmin()); } catch (e) { next(e); }
  });
  router.post("/admin/news-articles", manage, validate({ body: articleSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createArticle(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.patch("/admin/news-articles/:id", manage, validate({ body: updateArticleSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateArticle(getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/admin/news-articles/:id", manage, async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteArticle(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/admin/news-portals/bulk", manage, validate({ body: z.object({
    portals: z.array(z.object({
      name: z.string().min(1).max(120),
      logoUrl: z.string().url().optional(),
      websiteUrl: z.string().url().optional(),
    })).min(1).max(100),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.bulkCreatePortals(req.body.portals), 201); } catch (e) { next(e); }
  });
  return router;
}
