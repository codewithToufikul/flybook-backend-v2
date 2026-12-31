import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "@prisma/client";
import { verifyAccessToken } from "./tokens";
import { AppError } from "../errors/AppError";

export interface AuthUser {
  id: string;
  role: UserRole;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    next(AppError.unauthorized("Access token required"));
    return;
  }
  try {
    const payload = verifyAccessToken(header.slice("Bearer ".length));
    req.authUser = { id: payload.sub, role: payload.role };
    next();
  } catch {
    next(AppError.unauthorized("Invalid or expired access token"));
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(AppError.unauthorized());
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      next(AppError.forbidden("Insufficient permission"));
      return;
    }
    next();
  };
}

export function getAuthUser(req: Request): AuthUser {
  if (!req.authUser) throw AppError.unauthorized();
  return req.authUser;
}
