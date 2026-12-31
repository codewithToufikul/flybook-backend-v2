import { Router } from "express";
import { z } from "zod";
import { env } from "../../config/env";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, getAuthUser } from "../../shared/auth/auth-middleware";
import { AppError } from "../../shared/errors/AppError";
import { sendSuccess } from "../../shared/utils/response";
import { ALLOWED_CONTENT_TYPES, UPLOAD_FOLDERS, buildObjectKey, presignPutUrl } from "./upload.logic";

export function createUploadRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.post("/uploads/presigned-url", validate({ body: z.object({
    folder: z.enum(UPLOAD_FOLDERS),
    contentType: z.string().min(1).max(100),
    sizeBytes: z.number().int().min(1),
  }) }), async (req, res, next) => {
    try {
      if (!env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY || !env.AWS_S3_BUCKET_NAME) {
        throw new AppError(503, "UPLOAD_NOT_CONFIGURED", "File upload এখনো চালু হয়নি");
      }
      const allowed = ALLOWED_CONTENT_TYPES[req.body.contentType];
      if (!allowed) throw AppError.badRequest("এই file type upload করা যাবে না");
      if (req.body.sizeBytes > allowed.maxBytes) {
        throw AppError.badRequest(`File সর্বোচ্চ ${Math.round(allowed.maxBytes / 1024 / 1024)}MB হতে পারবে`);
      }
      const me = getAuthUser(req);
      const key = buildObjectKey(req.body.folder, me.id, req.body.contentType);
      const uploadUrl = presignPutUrl({
        bucket: env.AWS_S3_BUCKET_NAME,
        region: env.AWS_REGION,
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
        key,
        contentType: req.body.contentType,
        contentLength: req.body.sizeBytes,
      });
      const publicUrl = `https://${env.AWS_S3_BUCKET_NAME}.s3.${env.AWS_REGION}.amazonaws.com/${key}`;
      sendSuccess(res, { uploadUrl, publicUrl, key, expiresInSeconds: 900 });
    } catch (e) { next(e); }
  });

  return router;
}
