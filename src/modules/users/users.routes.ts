import { Router } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, getAuthUser } from "../../shared/auth/auth-middleware";
import { sendSuccess } from "../../shared/utils/response";
import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import { toPublicUser } from "../auth/auth.service";
import { getRequiredParam } from "../../shared/utils/params";

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  bio: z.string().trim().max(500).nullable().optional(),
  avatarUrl: z.string().url().nullable().optional(),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/).optional(),
});

export function createUsersRouter(): Router {
  const router = Router();

  // নিজের profile update — email/phone/role এখান থেকে বদলানো যাবে না
  router.patch("/me", requireAuth, validate({ body: updateProfileSchema }), async (req, res, next) => {
    try {
      const user = await prisma.user.update({
        where: { id: getAuthUser(req).id },
        data: req.body,
      });
      sendSuccess(res, { user: toPublicUser(user) });
    } catch (error) { next(error); }
  });

  // অন্যের public profile — email/phone কখনো নয়
  router.get("/:id", requireAuth, async (req, res, next) => {
    try {
      const user = await prisma.user.findUnique({ where: { id: getRequiredParam(req, "id") } });
      if (!user || user.status !== "ACTIVE") throw AppError.notFound("User not found");
      sendSuccess(res, {
        user: {
          id: user.id,
          name: user.name,
          username: user.username,
          avatarUrl: user.avatarUrl,
          bio: user.bio,
          createdAt: user.createdAt,
        },
      });
    } catch (error) { next(error); }
  });

  return router;
}
