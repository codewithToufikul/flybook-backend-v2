import { Router } from "express";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, getAuthUser } from "../../shared/auth/auth-middleware";
import { sendSuccess } from "../../shared/utils/response";
import { getRequiredParam } from "../../shared/utils/params";
import {
  commentSchema, createPostSchema, paginationSchema, peopleQuerySchema,
  reactionSchema, reportSchema, shareSchema, updatePostSchema, userIdBodySchema,
} from "./social.schemas";
import * as social from "./social.service";

export function createSocialRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  // Friends
  router.post("/friends/requests", validate({ body: userIdBodySchema }), async (req, res, next) => {
    try { sendSuccess(res, await social.sendFriendRequest(getAuthUser(req), req.body.userId), 201); }
    catch (error) { next(error); }
  });
  router.get("/friends/requests/received", async (req, res, next) => {
    try { sendSuccess(res, await social.listFriendRequests(getAuthUser(req), "received")); }
    catch (error) { next(error); }
  });
  router.get("/friends/requests/sent", async (req, res, next) => {
    try { sendSuccess(res, await social.listFriendRequests(getAuthUser(req), "sent")); }
    catch (error) { next(error); }
  });
  router.post("/friends/requests/:id/accept", async (req, res, next) => {
    try { sendSuccess(res, await social.respondFriendRequest(getAuthUser(req), getRequiredParam(req, "id"), true)); }
    catch (error) { next(error); }
  });
  router.post("/friends/requests/:id/reject", async (req, res, next) => {
    try { sendSuccess(res, await social.respondFriendRequest(getAuthUser(req), getRequiredParam(req, "id"), false)); }
    catch (error) { next(error); }
  });
  router.delete("/friends/requests/:id", async (req, res, next) => {
    try { sendSuccess(res, await social.cancelFriendRequest(getAuthUser(req), getRequiredParam(req, "id"))); }
    catch (error) { next(error); }
  });
  router.get("/friends", async (req, res, next) => {
    try { sendSuccess(res, await social.listFriends(getAuthUser(req))); }
    catch (error) { next(error); }
  });
  router.delete("/friends/:userId", async (req, res, next) => {
    try { sendSuccess(res, await social.unfriend(getAuthUser(req), getRequiredParam(req, "userId"))); }
    catch (error) { next(error); }
  });

  // Blocks
  router.post("/blocks", validate({ body: userIdBodySchema }), async (req, res, next) => {
    try { sendSuccess(res, await social.blockUser(getAuthUser(req), req.body.userId), 201); }
    catch (error) { next(error); }
  });
  router.get("/blocks", async (req, res, next) => {
    try { sendSuccess(res, await social.listBlocked(getAuthUser(req))); }
    catch (error) { next(error); }
  });
  router.delete("/blocks/:userId", async (req, res, next) => {
    try { sendSuccess(res, await social.unblockUser(getAuthUser(req), getRequiredParam(req, "userId"))); }
    catch (error) { next(error); }
  });

  // People / search (email/phone কখনো নয়)
  router.get("/people", validate({ query: peopleQuerySchema }), async (req, res, next) => {
    try { sendSuccess(res, await social.listPeople(getAuthUser(req), req.query as never)); }
    catch (error) { next(error); }
  });

  // Posts
  router.post("/posts", validate({ body: createPostSchema }), async (req, res, next) => {
    try { sendSuccess(res, await social.createPost(getAuthUser(req), req.body), 201); }
    catch (error) { next(error); }
  });
  router.get("/posts/feed", validate({ query: paginationSchema }), async (req, res, next) => {
    try { sendSuccess(res, await social.getFeed(getAuthUser(req), req.query as never)); }
    catch (error) { next(error); }
  });
  router.get("/posts/:id", async (req, res, next) => {
    try { sendSuccess(res, await social.getPost(getAuthUser(req), getRequiredParam(req, "id"))); }
    catch (error) { next(error); }
  });
  router.patch("/posts/:id", validate({ body: updatePostSchema }), async (req, res, next) => {
    try { sendSuccess(res, await social.updatePost(getAuthUser(req), getRequiredParam(req, "id"), req.body)); }
    catch (error) { next(error); }
  });
  router.delete("/posts/:id", async (req, res, next) => {
    try { sendSuccess(res, await social.deletePost(getAuthUser(req), getRequiredParam(req, "id"))); }
    catch (error) { next(error); }
  });
  router.post("/posts/:id/reactions", validate({ body: reactionSchema }), async (req, res, next) => {
    try { sendSuccess(res, await social.reactToPost(getAuthUser(req), getRequiredParam(req, "id"), req.body.type)); }
    catch (error) { next(error); }
  });
  router.post("/posts/:id/comments", validate({ body: commentSchema }), async (req, res, next) => {
    try { sendSuccess(res, await social.addComment(getAuthUser(req), getRequiredParam(req, "id"), req.body.content), 201); }
    catch (error) { next(error); }
  });
  router.get("/posts/:id/comments", validate({ query: paginationSchema }), async (req, res, next) => {
    try { sendSuccess(res, await social.listComments(getAuthUser(req), getRequiredParam(req, "id"), req.query as never)); }
    catch (error) { next(error); }
  });
  router.delete("/comments/:id", async (req, res, next) => {
    try { sendSuccess(res, await social.deleteComment(getAuthUser(req), getRequiredParam(req, "id"))); }
    catch (error) { next(error); }
  });
  router.post("/posts/:id/share", validate({ body: shareSchema }), async (req, res, next) => {
    try { sendSuccess(res, await social.sharePost(getAuthUser(req), getRequiredParam(req, "id"), req.body.message), 201); }
    catch (error) { next(error); }
  });

  // Reports / referral
  router.post("/reports", validate({ body: reportSchema }), async (req, res, next) => {
    try { sendSuccess(res, await social.createReport(getAuthUser(req), req.body), 201); }
    catch (error) { next(error); }
  });
  router.get("/referrals/me", async (req, res, next) => {
    try { sendSuccess(res, await social.myReferrals(getAuthUser(req))); }
    catch (error) { next(error); }
  });

  return router;
}
