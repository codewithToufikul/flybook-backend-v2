import { z } from "zod";
export const transferSchema = z.object({
  receiverUsername: z.string().trim().min(1).max(60),
  asset: z.enum(["COIN", "CASH"]),
  amount: z.number().int().positive(),
  idempotencyKey: z.string().trim().min(8).max(100),
});
export const withdrawSchema = z.object({
  amountPoisa: z.number().int().positive(),
  method: z.enum(["BKASH", "NAGAD", "ROCKET", "UPAY", "BANK"]),
  accountNumber: z.string().trim().min(6).max(40),
});
export const adminAdjustSchema = z.object({
  userId: z.string().uuid(),
  asset: z.enum(["COIN", "CASH"]),
  amount: z.number().int().refine((v) => v !== 0, "amount cannot be zero"),
  reason: z.string().trim().min(3).max(300),
});
export const withdrawReviewSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED", "PAID"]),
  note: z.string().trim().max(300).optional(),
});
