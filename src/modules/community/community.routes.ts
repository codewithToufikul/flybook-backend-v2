import { Router } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { requirePermission } from "../../shared/auth/permissions";
import { requireAuth, getAuthUser } from "../../shared/auth/auth-middleware";
import { sendSuccess } from "../../shared/utils/response";
import { getRequiredParam } from "../../shared/utils/params";
import { createCommunityPostSchema, createCommunitySchema, pinSchema, roleBodySchema, updateCommunityPostSchema, updateCommunitySchema } from "./community.schemas";
import * as svc from "./community.service";

export function createCommunityRouter(): Router {
  const router = Router();
  router.use(requireAuth);
  router.post("/communities", validate({ body: createCommunitySchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createCommunity(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/communities", async (req, res, next) => {
    try { sendSuccess(res, await svc.listCommunities(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/communities/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.getCommunity(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.patch("/communities/:id", validate({ body: updateCommunitySchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateCommunity(getAuthUser(req), getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.post("/communities/:id/follow", async (req, res, next) => {
    try { sendSuccess(res, await svc.followCommunity(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.delete("/communities/:id/follow", async (req, res, next) => {
    try { sendSuccess(res, await svc.unfollowCommunity(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/communities/:id/members", async (req, res, next) => {
    try { sendSuccess(res, await svc.listMembers(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/communities/:id/roles", validate({ body: roleBodySchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.setMemberRole(getAuthUser(req), getRequiredParam(req, "id"), req.body.userId, req.body.role)); } catch (e) { next(e); }
  });
  router.post("/communities/:id/posts", validate({ body: createCommunityPostSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createCommunityPost(getAuthUser(req), getRequiredParam(req, "id"), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/communities/:id/posts", validate({ query: z.object({ accessCode: z.string().max(64).optional() }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.listCommunityPosts(getAuthUser(req), getRequiredParam(req, "id"), req.query.accessCode as string | undefined)); } catch (e) { next(e); }
  });
  router.patch("/community-posts/:id", validate({ body: updateCommunityPostSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateCommunityPost(getAuthUser(req), getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/community-posts/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteCommunityPost(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/community-posts/:id/pin", validate({ body: pinSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.pinCommunityPost(getAuthUser(req), getRequiredParam(req, "id"), req.body.pin)); } catch (e) { next(e); }
  });
  router.post("/community-posts/:id/like", async (req, res, next) => {
    try { sendSuccess(res, await svc.toggleCommunityPostLike(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.delete("/communities/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteCommunity(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/communities/:id/invite", validate({ body: z.object({ userId: z.string().min(1) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.inviteToCommunity(getAuthUser(req), getRequiredParam(req, "id"), req.body.userId), 201); } catch (e) { next(e); }
  });
  router.get("/my-communities", async (req, res, next) => {
    try { sendSuccess(res, await svc.listMyCommunities(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/community-posts/:id/likes", async (req, res, next) => {
    try { sendSuccess(res, await svc.listCommunityPostLikes(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/community-posts/:id/course", async (req, res, next) => {
    try { sendSuccess(res, await svc.communityPostCourse(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/admin/communities", requirePermission("communities.moderate"), async (_req, res, next) => {
    try { sendSuccess(res, await svc.adminCommunities()); } catch (e) { next(e); }
  });
  return router;
}
