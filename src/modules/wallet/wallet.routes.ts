import { Router } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, getAuthUser } from "../../shared/auth/auth-middleware";
import { requirePermission } from "../../shared/auth/permissions";
import { sendSuccess } from "../../shared/utils/response";
import { getRequiredParam } from "../../shared/utils/params";
import { adminAdjustSchema, transferSchema, withdrawReviewSchema, withdrawSchema } from "./wallet.schemas";
import * as svc from "./wallet.service";

export function createWalletRouter(): Router {
  const router = Router();
  router.use(requireAuth);
  router.get("/wallet", async (req, res, next) => {
    try { sendSuccess(res, await svc.getWallet(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/wallet/ledger", validate({ query: z.object({ limit: z.coerce.number().int().min(1).max(100).default(50) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.listLedger(getAuthUser(req), Number(req.query.limit ?? 50))); } catch (e) { next(e); }
  });
  router.post("/wallet/browsing-claim", async (req, res, next) => {
    try { sendSuccess(res, await svc.claimBrowsingReward(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.post("/wallet/transfer", validate({ body: transferSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.transfer(getAuthUser(req), req.body)); } catch (e) { next(e); }
  });
  router.post("/wallet/withdraw", validate({ body: withdrawSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.requestWithdraw(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/wallet/withdraws", async (req, res, next) => {
    try { sendSuccess(res, await svc.listMyWithdraws(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/admin/wallet/withdraws", requirePermission("wallet.manage"), validate({ query: z.object({ status: z.enum(["PENDING", "APPROVED", "REJECTED", "PAID"]).optional() }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.listWithdrawsAdmin(typeof req.query.status === "string" ? req.query.status : undefined)); } catch (e) { next(e); }
  });
  router.patch("/admin/wallet/withdraws/:id", requirePermission("wallet.manage"), validate({ body: withdrawReviewSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.reviewWithdraw(getAuthUser(req), getRequiredParam(req, "id"), req.body.status, req.body.note)); } catch (e) { next(e); }
  });
  router.post("/admin/wallet/adjust", requirePermission("wallet.manage"), validate({ body: adminAdjustSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.adminAdjust(getAuthUser(req), req.body)); } catch (e) { next(e); }
  });
  return router;
}
