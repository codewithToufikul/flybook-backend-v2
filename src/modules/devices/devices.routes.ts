import { Router } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, getAuthUser } from "../../shared/auth/auth-middleware";
import { sendSuccess } from "../../shared/utils/response";
import { prisma } from "../../infra/db/prisma";
import { getRequiredParam } from "../../shared/utils/params";

const registerDeviceSchema = z.object({
  platform: z.enum(["ANDROID", "IOS", "WEB"]),
  fcmToken: z.string().min(10).optional(),
  voipToken: z.string().min(10).optional(),
  appVersion: z.string().max(30).optional(),
});

export function createDevicesRouter(): Router {
  const router = Router();

  router.post("/", requireAuth, validate({ body: registerDeviceSchema }), async (req, res, next) => {
    try {
      const userId = getAuthUser(req).id;
      const { platform, fcmToken, voipToken, appVersion } = req.body;
      // একই FCM token অন্য user-এর থাকলে এই user-এর নামে চলে আসবে (একই ফোনে account বদল)
      const device = fcmToken
        ? await prisma.device.upsert({
            where: { fcmToken },
            create: { userId, platform, fcmToken, ...(voipToken ? { voipToken } : {}), ...(appVersion ? { appVersion } : {}) },
            update: { userId, platform, lastSeenAt: new Date(), ...(voipToken ? { voipToken } : {}), ...(appVersion ? { appVersion } : {}) },
          })
        : await prisma.device.create({
            data: { userId, platform, ...(voipToken ? { voipToken } : {}), ...(appVersion ? { appVersion } : {}) },
          });
      sendSuccess(res, { device: { id: device.id, platform: device.platform } }, 201);
    } catch (error) { next(error); }
  });

  router.delete("/:id", requireAuth, async (req, res, next) => {
    try {
      await prisma.device.deleteMany({
        where: { id: getRequiredParam(req, "id"), userId: getAuthUser(req).id },
      });
      sendSuccess(res, { message: "Device removed" });
    } catch (error) { next(error); }
  });

  return router;
}
