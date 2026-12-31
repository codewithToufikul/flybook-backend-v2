import { z } from "zod";
import { ADMIN_PERMISSIONS } from "../../shared/auth/permissions";
export const accessUserSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["USER", "ADMIN", "SUPER_ADMIN"]).optional(),
  adminPermissions: z.array(z.enum(ADMIN_PERMISSIONS)).max(ADMIN_PERMISSIONS.length).optional(),
});
export const reportReviewSchema = z.object({
  status: z.enum(["REVIEWED", "ACTIONED", "DISMISSED"]),
});
