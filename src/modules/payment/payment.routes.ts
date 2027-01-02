import { Router } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, getAuthUser } from "../../shared/auth/auth-middleware";
import { sendSuccess } from "../../shared/utils/response";
import { getRequiredParam } from "../../shared/utils/params";
import * as svc from "./payment.service";

export function createPaymentRouter(): Router {
  const router = Router();

  // EPS redirect callback — public, কিন্তু সিদ্ধান্ত server-side verification-এই হয়
  router.get("/payments/callback", validate({ query: z.object({
    merchantTransactionId: z.string().min(1),
    result: z.string().optional(),
  }) }), async (req, res, next) => {
    try {
      const merchantTransactionId = String(req.query.merchantTransactionId);
      const result = typeof req.query.result === "string" ? req.query.result : "";
      if (result === "failed" || result === "cancelled") {
        await svc.markPaymentResult(merchantTransactionId, result);
        res.status(200).send(`<h3>Payment ${result}</h3><a href="flybook://payment-result?status=${result}&merchantTransactionId=${merchantTransactionId}">App-এ ফিরুন</a>`);
        return;
      }
      const outcome = await svc.verifyPayment(merchantTransactionId);
      const ok = outcome.payment.status === "PAID";
      res.status(200).send(
        `<h3>${ok ? "Payment Successful" : "Payment যাচাই হয়নি"}</h3>` +
        `<a href="flybook://payment-result?status=${ok ? "success" : "unconfirmed"}&merchantTransactionId=${merchantTransactionId}">App-এ ফিরুন</a>`,
      );
    } catch (e) { next(e); }
  });

  router.use(requireAuth);

  router.post("/payments/topup", validate({ body: z.object({
    amountPoisa: z.number().int().min(100).max(10_000_000),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.initiateTopup(getAuthUser(req), req.body.amountPoisa), 201); } catch (e) { next(e); }
  });
  router.post("/payments/order", validate({ body: z.object({
    orderId: z.string().min(1),
    mode: z.enum(["FULL_DUE", "ADVANCE_DELIVERY"]).default("FULL_DUE"),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.initiateOrderPayment(getAuthUser(req), req.body.orderId, req.body.mode), 201); } catch (e) { next(e); }
  });
  router.get("/payments/:merchantTransactionId", async (req, res, next) => {
    try { sendSuccess(res, await svc.getPayment(getAuthUser(req), getRequiredParam(req, "merchantTransactionId"))); } catch (e) { next(e); }
  });
  // Client শুধু verify চাইতে পারে — সিদ্ধান্ত EPS-এর উত্তরে, client-এর কথায় নয়
  router.post("/payments/:merchantTransactionId/verify", async (req, res, next) => {
    try {
      const merchantTransactionId = getRequiredParam(req, "merchantTransactionId");
      await svc.getPayment(getAuthUser(req), merchantTransactionId);
      sendSuccess(res, await svc.verifyPayment(merchantTransactionId));
    } catch (e) { next(e); }
  });

  // পুরনো flow: payment সফল হলেই order তৈরি
  router.post("/payments/order-checkout", validate({ body: z.object({
    items: z.array(z.object({
      productId: z.string().min(1),
      quantity: z.number().int().min(1).max(100),
      selectedSize: z.string().max(40).optional(),
      selectedColor: z.string().max(40).optional(),
    })).min(1).max(50),
    addressId: z.string().min(1).optional(),
    shipping: z.object({
      name: z.string().min(1).max(80),
      phone: z.string().min(6).max(20),
      district: z.string().min(1).max(60),
      address: z.string().min(1).max(500),
    }).optional(),
    coinsUsed: z.number().int().min(0).default(0),
    useCashWallet: z.boolean().default(false),
    mode: z.enum(["FULL_DUE", "ADVANCE_DELIVERY"]).default("ADVANCE_DELIVERY"),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.initiateOrderCheckout(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });

  return router;
}
