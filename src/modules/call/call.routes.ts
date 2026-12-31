import { Router } from "express";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, getAuthUser } from "../../shared/auth/auth-middleware";
import { sendSuccess } from "../../shared/utils/response";
import { getRequiredParam } from "../../shared/utils/params";
import { startCallSchema } from "./call.schemas";
import * as svc from "./call.service";

export function createCallRouter(): Router {
  const router = Router();
  router.use(requireAuth);
  router.post("/calls", validate({ body: startCallSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.startCall(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/calls", async (req, res, next) => {
    try { sendSuccess(res, await svc.listCalls(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/calls/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.getCall(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/calls/:id/accept", async (req, res, next) => {
    try { sendSuccess(res, await svc.acceptCall(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/calls/:id/reject", async (req, res, next) => {
    try { sendSuccess(res, await svc.rejectCall(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/calls/:id/end", async (req, res, next) => {
    try { sendSuccess(res, await svc.endCall(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  return router;
}
