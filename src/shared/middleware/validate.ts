import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";

interface ValidateSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

/** প্রতি request Zod দিয়ে validate — ভুল data service পর্যন্ত পৌঁছাবেই না। */
export function validate(schemas: ValidateSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.body) req.body = schemas.body.parse(req.body);
      // Express 5-এ req.query শুধু getter — Object.assign কাজ করে না, defineProperty লাগে।
      if (schemas.query) {
        const parsed = schemas.query.parse(req.query);
        Object.defineProperty(req, "query", { value: parsed, writable: true, configurable: true });
      }
      if (schemas.params) {
        const parsed = schemas.params.parse(req.params);
        Object.defineProperty(req, "params", { value: parsed, writable: true, configurable: true });
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
