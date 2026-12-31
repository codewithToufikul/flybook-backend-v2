import { Router, type Request } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { authRateLimit, otpRateLimit } from "../../shared/middleware/auth-rate-limit";
import { requireAuth, getAuthUser } from "../../shared/auth/auth-middleware";
import { sendSuccess } from "../../shared/utils/response";
import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import {
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  resendOtpSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "./auth.schemas";
import * as authService from "./auth.service";

function sessionMeta(req: Request) {
  return {
    ...(req.headers["user-agent"] ? { userAgent: req.headers["user-agent"] } : {}),
    ...(req.ip ? { ipAddress: req.ip } : {}),
  };
}

export function createAuthRouter(): Router {
  const router = Router();

  router.post("/change-email/request", requireAuth, otpRateLimit, validate({ body: z.object({ newEmail: z.string().trim().toLowerCase().email().max(254) }) }), async (req, res, next) => {
    try { sendSuccess(res, await authService.requestEmailChange(getAuthUser(req).id, req.body.newEmail)); } catch (error) { next(error); }
  });
  router.post("/change-email/confirm", requireAuth, validate({ body: z.object({
    newEmail: z.string().trim().toLowerCase().email().max(254),
    otp: z.string().regex(/^\d{6}$/),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await authService.confirmEmailChange(getAuthUser(req).id, req.body.newEmail, req.body.otp)); } catch (error) { next(error); }
  });

  router.post("/phone-otp", requireAuth, otpRateLimit, validate({ body: z.object({ phone: z.string().trim().min(6).max(20) }) }), async (req, res, next) => {
    try { sendSuccess(res, await authService.requestPhoneOtp(getAuthUser(req).id, req.body.phone)); } catch (error) { next(error); }
  });
  router.post("/verify-phone", requireAuth, validate({ body: z.object({
    phone: z.string().trim().min(6).max(20),
    otp: z.string().regex(/^\d{6}$/),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await authService.verifyPhone(getAuthUser(req).id, req.body.phone, req.body.otp)); } catch (error) { next(error); }
  });

  router.get("/check-username", validate({ query: z.object({ username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/) }) }), async (req, res, next) => {
    try { sendSuccess(res, await authService.checkUsername(String(req.query.username))); } catch (error) { next(error); }
  });
  router.post("/change-password", requireAuth, validate({ body: z.object({
    currentPassword: z.string().min(1).max(72),
    newPassword: z.string().min(8).max(72),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await authService.changePassword(getAuthUser(req).id, req.body.currentPassword, req.body.newPassword)); } catch (error) { next(error); }
  });
  router.post("/deactivate", requireAuth, validate({ body: z.object({ password: z.string().min(1).max(72) }) }), async (req, res, next) => {
    try { sendSuccess(res, await authService.deactivateAccount(getAuthUser(req).id, req.body.password)); } catch (error) { next(error); }
  });

  router.post("/register", authRateLimit, validate({ body: registerSchema }), async (req, res, next) => {
    try {
      sendSuccess(res, await authService.register(req.body), 201);
    } catch (error) { next(error); }
  });

  router.post("/verify-email", otpRateLimit, validate({ body: verifyEmailSchema }), async (req, res, next) => {
    try {
      sendSuccess(res, await authService.verifyEmail(req.body.email, req.body.otp));
    } catch (error) { next(error); }
  });

  router.post("/resend-otp", otpRateLimit, validate({ body: resendOtpSchema }), async (req, res, next) => {
    try {
      sendSuccess(res, await authService.resendOtp(req.body.email));
    } catch (error) { next(error); }
  });

  router.post("/login", authRateLimit, validate({ body: loginSchema }), async (req, res, next) => {
    try {
      sendSuccess(res, await authService.login(req.body, sessionMeta(req)));
    } catch (error) { next(error); }
  });

  router.post("/refresh", validate({ body: refreshSchema }), async (req, res, next) => {
    try {
      sendSuccess(res, await authService.refresh(req.body.refreshToken, sessionMeta(req)));
    } catch (error) { next(error); }
  });

  router.post("/logout", validate({ body: refreshSchema }), async (req, res, next) => {
    try {
      sendSuccess(res, await authService.logout(req.body.refreshToken));
    } catch (error) { next(error); }
  });

  router.post("/forgot-password", otpRateLimit, validate({ body: forgotPasswordSchema }), async (req, res, next) => {
    try {
      sendSuccess(res, await authService.forgotPassword(req.body.email));
    } catch (error) { next(error); }
  });

  router.post("/reset-password", otpRateLimit, validate({ body: resetPasswordSchema }), async (req, res, next) => {
    try {
      sendSuccess(res, await authService.resetPassword(req.body.email, req.body.otp, req.body.newPassword));
    } catch (error) { next(error); }
  });

  router.get("/me", requireAuth, async (req, res, next) => {
    try {
      const user = await prisma.user.findUnique({ where: { id: getAuthUser(req).id } });
      if (!user) throw AppError.notFound("User not found");
      sendSuccess(res, { user: authService.toPublicUser(user) });
    } catch (error) { next(error); }
  });

  return router;
}
