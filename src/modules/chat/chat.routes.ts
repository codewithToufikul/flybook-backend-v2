import { Router } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, getAuthUser } from "../../shared/auth/auth-middleware";
import { sendSuccess } from "../../shared/utils/response";
import { getRequiredParam } from "../../shared/utils/params";
import { directConversationSchema, editMessageSchema, groupConversationSchema, messageListSchema, sendMessageSchema } from "./chat.schemas";
import * as svc from "./chat.service";

export function createChatRouter(): Router {
  const router = Router();
  router.use(requireAuth);
  router.post("/conversations/direct", validate({ body: directConversationSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.getOrCreateDirectConversation(getAuthUser(req), req.body.userId)); } catch (e) { next(e); }
  });
  router.post("/conversations/group", validate({ body: groupConversationSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createGroupConversation(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/conversations", async (req, res, next) => {
    try { sendSuccess(res, await svc.listConversations(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/conversations/:id/messages", validate({ query: messageListSchema }), async (req, res, next) => {
    try {
      sendSuccess(res, await svc.listMessages(getAuthUser(req), getRequiredParam(req, "id"), {
        limit: Number(req.query.limit ?? 50),
        ...(typeof req.query.cursor === "string" ? { cursor: req.query.cursor } : {}),
      }));
    } catch (e) { next(e); }
  });
  router.post("/conversations/:id/messages", validate({ body: sendMessageSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.sendMessage(getAuthUser(req), getRequiredParam(req, "id"), req.body), 201); } catch (e) { next(e); }
  });
  router.post("/conversations/:id/read", async (req, res, next) => {
    try { sendSuccess(res, await svc.markConversationRead(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.patch("/messages/:id", validate({ body: editMessageSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.editMessage(getAuthUser(req), getRequiredParam(req, "id"), req.body.text)); } catch (e) { next(e); }
  });
  router.delete("/messages/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteMessage(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/messages/unread-count", async (req, res, next) => {
    try { sendSuccess(res, await svc.unreadMessageCount(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.post("/conversations/:id/mute", async (req, res, next) => {
    try { sendSuccess(res, await svc.toggleMute(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/conversations/:id/members", validate({ body: z.object({ userId: z.string().min(1) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.addGroupMember(getAuthUser(req), getRequiredParam(req, "id"), req.body.userId), 201); } catch (e) { next(e); }
  });
  router.delete("/conversations/:id/members/:userId", async (req, res, next) => {
    try { sendSuccess(res, await svc.removeGroupMember(getAuthUser(req), getRequiredParam(req, "id"), getRequiredParam(req, "userId"))); } catch (e) { next(e); }
  });
  router.post("/conversations/:id/leave", async (req, res, next) => {
    try { sendSuccess(res, await svc.leaveConversation(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.delete("/conversations/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteConversation(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  return router;
}
