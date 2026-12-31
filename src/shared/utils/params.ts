import type { Request } from "express";
import { AppError } from "../errors/AppError";

/** Express 5-এ req.params-এর type string | string[] | undefined — নিরাপদে একটা string বের করা। */
export function getRequiredParam(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== "string" || value.length === 0) {
    throw AppError.badRequest(`Missing parameter: ${name}`);
  }
  return value;
}
