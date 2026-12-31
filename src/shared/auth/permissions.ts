import type { NextFunction, Request, Response } from "express";
import { prisma } from "../../infra/db/prisma";
import { AppError } from "../errors/AppError";

/** Sub-admin permission-এর নির্দিষ্ট তালিকা — পুরনো code-এ এটা ছিল না, save হতো কিন্তু enforce হতো না। */
export const ADMIN_PERMISSIONS = [
  "news.manage",
  "channels.manage",
  "communities.moderate",
  "reports.review",
  "users.moderate",
  "wallet.manage",
  "marketplace.manage",
  "jobs.manage",
  "hospital.manage",
] as const;
export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

/** ADMIN/SUPER_ADMIN সব পারে; সাধারণ user-এর ক্ষেত্রে adminPermissions-এ থাকতে হবে। */
export function requirePermission(permission: AdminPermission) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser) throw AppError.unauthorized();
      if (req.authUser.role === "ADMIN" || req.authUser.role === "SUPER_ADMIN") {
        next();
        return;
      }
      const user = await prisma.user.findUnique({
        where: { id: req.authUser.id },
        select: { adminPermissions: true, status: true },
      });
      if (!user || user.status !== "ACTIVE" || !user.adminPermissions.includes(permission)) {
        throw AppError.forbidden("Insufficient permission");
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function isAdminRole(role: string): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN";
}
