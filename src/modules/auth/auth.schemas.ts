import { z } from "zod";

const email = z.string().trim().toLowerCase().email().max(254);
const password = z.string().min(8).max(72);
const otp = z.string().regex(/^\d{6}$/, "OTP must be 6 digits");

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email,
  password,
  phone: z.string().trim().min(6).max(20).optional(),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,30}$/)
    .optional(),
  referrerUsername: z.string().trim().toLowerCase().max(30).optional(),
});

export const verifyEmailSchema = z.object({ email, otp });
export const resendOtpSchema = z.object({ email });
export const loginSchema = z.object({
  email: email.optional(),
  phone: z.string().trim().min(6).max(20).optional(),
  password: z.string().min(1).max(72),
}).refine((v) => Boolean(v.email || v.phone), { message: "Email অথবা phone দাও" });
export const refreshSchema = z.object({ refreshToken: z.string().min(20) });
export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({ email, otp, newPassword: password });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
