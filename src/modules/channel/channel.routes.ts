import { Router } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, getAuthUser } from "../../shared/auth/auth-middleware";
import { requirePermission } from "../../shared/auth/permissions";
import { sendSuccess } from "../../shared/utils/response";
import { getRequiredParam } from "../../shared/utils/params";
import { channelMessageSchema, createChannelSchema, updateChannelMessageSchema, updateChannelSchema } from "./channel.schemas";
import * as svc from "./channel.service";

export function createChannelRouter(): Router {
  const router = Router();
  router.use(requireAuth);
  router.post("/channels", validate({ body: createChannelSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createChannel(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/channels", async (req, res, next) => {
    try { sendSuccess(res, await svc.listChannels(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/admin/channels", requirePermission("channels.manage"), async (req, res, next) => {
    try { sendSuccess(res, await svc.listChannelsAdmin(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/channels/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.getChannel(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.patch("/channels/:id", validate({ body: updateChannelSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateChannel(getAuthUser(req), getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/channels/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteChannel(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/channels/:id/join", async (req, res, next) => {
    try { sendSuccess(res, await svc.joinChannel(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/channels/:id/leave", async (req, res, next) => {
    try { sendSuccess(res, await svc.leaveChannel(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/channels/:id/messages", validate({ query: z.object({ limit: z.coerce.number().int().min(1).max(100).default(50) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.listChannelMessages(getAuthUser(req), getRequiredParam(req, "id"), Number(req.query.limit ?? 50))); } catch (e) { next(e); }
  });
  router.post("/channels/:id/messages", validate({ body: channelMessageSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.postChannelMessage(getAuthUser(req), getRequiredParam(req, "id"), req.body), 201); } catch (e) { next(e); }
  });
  router.patch("/channels/:id/messages/:messageId", validate({ body: updateChannelMessageSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateChannelMessage(getAuthUser(req), getRequiredParam(req, "id"), getRequiredParam(req, "messageId"), req.body.text)); } catch (e) { next(e); }
  });
  router.delete("/channels/:id/messages/:messageId", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteChannelMessage(getAuthUser(req), getRequiredParam(req, "id"), getRequiredParam(req, "messageId"))); } catch (e) { next(e); }
  });
  router.get("/channels/:id/members", async (req, res, next) => {
    try { sendSuccess(res, await svc.listChannelMembers(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/channels/:id/messages/:messageId/broadcast", async (req, res, next) => {
    try { sendSuccess(res, await svc.broadcastToFeed(getAuthUser(req), getRequiredParam(req, "id"), getRequiredParam(req, "messageId")), 201); } catch (e) { next(e); }
  });
  router.get("/channels/:id/messages/:messageId", async (req, res, next) => {
    try { sendSuccess(res, await svc.getChannelMessage(getAuthUser(req), getRequiredParam(req, "id"), getRequiredParam(req, "messageId"))); } catch (e) { next(e); }
  });
  return router;
}
