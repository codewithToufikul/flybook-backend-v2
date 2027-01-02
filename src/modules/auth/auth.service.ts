import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import type { OtpPurpose, User } from "@prisma/client";
import { prisma } from "../../infra/db/prisma";
import { env } from "../../config/env";
import { AppError } from "../../shared/errors/AppError";
import {
  generateOtp,
  generateRefreshToken,
  hashOtp,
  hashToken,
  safeEqualHex,
  signAccessToken,
} from "../../shared/auth/tokens";
import { notify } from "../notification/notification.service";
import { otpSender } from "./otp-sender";
import type { LoginInput, RegisterInput } from "./auth.schemas";

const BCRYPT_ROUNDS = 12;
const MAX_OTP_ATTEMPTS = 5;
// User না থাকলেও bcrypt compare চালানো হয়, যাতে timing দিয়ে email আছে কিনা বোঝা না যায়
const DUMMY_HASH = "$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva";

export interface PublicUser {
  id: string;
  name: string;
  username: string | null;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  bio: string | null;
  role: User["role"];
  emailVerified: boolean;
  createdAt: Date;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    role: user.role,
    emailVerified: user.emailVerifiedAt !== null,
    createdAt: user.createdAt,
  };
}

async function issueOtp(identifier: string, purpose: OtpPurpose): Promise<void> {
  const code = generateOtp();
  await prisma.otpCode.updateMany({
    where: { identifier, purpose, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  await prisma.otpCode.create({
    data: {
      identifier,
      purpose,
      codeHash: hashOtp(identifier, purpose, code),
      expiresAt: new Date(Date.now() + env.OTP_TTL_MINUTES * 60_000),
    },
  });
  await otpSender.send(identifier, purpose, code);
}

async function verifyOtp(
  identifier: string,
  purpose: OtpPurpose,
  code: string,
): Promise<void> {
  const record = await prisma.otpCode.findFirst({
    where: { identifier, purpose, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!record || record.expiresAt < new Date()) {
    throw AppError.badRequest("OTP expired or not found. Request a new one.");
  }
  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    throw AppError.badRequest("Too many OTP attempts. Request a new one.");
  }
  const matches = safeEqualHex(record.codeHash, hashOtp(identifier, purpose, code));
  if (!matches) {
    await prisma.otpCode.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    throw AppError.badRequest("Invalid OTP");
  }
  await prisma.otpCode.update({
    where: { id: record.id },
    data: { consumedAt: new Date() },
  });
}

interface SessionMeta {
  userAgent?: string;
  ipAddress?: string;
}

async function createSession(user: User, familyId: string, meta: SessionMeta) {
  const refreshToken = generateRefreshToken();
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      familyId,
      expiresAt: new Date(
        Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60_000,
      ),
      ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
    },
  });
  return {
    accessToken: signAccessToken(user.id, user.role),
    refreshToken,
    tokenType: "Bearer" as const,
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    user: toPublicUser(user),
  };
}

export async function register(input: RegisterInput) {
  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { email: input.email },
        ...(input.phone ? [{ phone: input.phone }] : []),
        ...(input.username ? [{ username: input.username }] : []),
      ],
    },
  });
  if (existing) {
    throw AppError.conflict("Email, phone or username already in use");
  }
  const referrer = input.referrerUsername
    ? await prisma.user.findUnique({ where: { username: input.referrerUsername }, select: { id: true } })
    : null;
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  let username = input.username;
  if (!username) {
    const base = (input.email.split("@")[0] ?? "user").replace(/[^a-z0-9_]/gi, "").toLowerCase() || "user";
    username = base;
    let suffix = 1;
    while (await prisma.user.findUnique({ where: { username }, select: { id: true } })) {
      username = `${base}${suffix}`;
      suffix += 1;
    }
  }
  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash,
      ...(input.phone ? { phone: input.phone } : {}),
      username,
      ...(referrer ? { referredById: referrer.id } : {}),
    },
  });
  await issueOtp(user.email, "EMAIL_VERIFY");
  if (referrer) {
    await notify({
      userId: referrer.id, actorId: user.id, type: "SYSTEM",
      title: "New referral", body: "তোমার referral দিয়ে একজন join করেছে",
    }).catch(() => undefined);
  }
  return { user: toPublicUser(user), message: "OTP sent to email" };
}

export async function verifyEmail(email: string, code: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw AppError.badRequest("Invalid OTP");
  await verifyOtp(email, "EMAIL_VERIFY", code);
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: new Date() },
  });
  return { user: toPublicUser(updated) };
}

export async function resendOtp(email: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (user && !user.emailVerifiedAt) {
    await issueOtp(email, "EMAIL_VERIFY");
  }
  // Email আছে কিনা জানানো হবে না
  return { message: "If the account needs verification, an OTP has been sent" };
}

export async function login(input: LoginInput, meta: SessionMeta) {
  const user = input.email
    ? await prisma.user.findUnique({ where: { email: input.email } })
    : await prisma.user.findUnique({ where: { phone: input.phone as string } });
  const passwordOk = await bcrypt.compare(
    input.password,
    user?.passwordHash ?? DUMMY_HASH,
  );
  if (!user || !passwordOk) {
    throw AppError.unauthorized("Invalid email/phone or password");
  }
  if (user.status !== "ACTIVE") {
    throw AppError.forbidden("Account is not active");
  }
  if (!user.emailVerifiedAt) {
    throw AppError.forbidden("Email not verified. Verify with the OTP first.");
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });
  await prisma.auditLog.create({
    data: {
      actorId: user.id,
      action: "auth.login",
      entityType: "user",
      entityId: user.id,
      ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
    },
  });
  return createSession(user, randomUUID(), meta);
}

export async function refresh(refreshToken: string, meta: SessionMeta) {
  const record = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(refreshToken) },
    include: { user: true },
  });
  if (!record) throw AppError.unauthorized("Invalid refresh token");

  if (record.revokedAt) {
    // পুরনো (revoked) token আবার ব্যবহার = চুরির লক্ষণ — পুরো family বন্ধ
    await prisma.refreshToken.updateMany({
      where: { familyId: record.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw AppError.unauthorized("Refresh token reuse detected. Login again.");
  }
  if (record.expiresAt < new Date()) {
    throw AppError.unauthorized("Refresh token expired. Login again.");
  }
  if (record.user.status !== "ACTIVE") {
    throw AppError.forbidden("Account is not active");
  }

  const session = await createSession(record.user, record.familyId, meta);
  await prisma.refreshToken.update({
    where: { id: record.id },
    data: { revokedAt: new Date() },
  });
  return session;
}

export async function logout(refreshToken: string) {
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { message: "Logged out" };
}

export async function forgotPassword(email: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (user && user.status === "ACTIVE") {
    await issueOtp(email, "PASSWORD_RESET");
  }
  return { message: "If the account exists, a password reset OTP has been sent" };
}

export async function resetPassword(email: string, code: string, newPassword: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw AppError.badRequest("Invalid OTP");
  await verifyOtp(email, "PASSWORD_RESET", code);
  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
  // Password বদলালে সব session বন্ধ
  await prisma.refreshToken.updateMany({
    where: { userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await prisma.auditLog.create({
    data: { actorId: user.id, action: "auth.password_reset", entityType: "user", entityId: user.id },
  });
  return { message: "Password reset. Login with the new password." };
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw AppError.notFound("User not found");
  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok) throw AppError.unauthorized("বর্তমান password ভুল");
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(newPassword, BCRYPT_ROUNDS) } }),
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  return { message: "Password বদল হয়েছে, আবার login করো" };
}

export async function checkUsername(username: string) {
  const existing = await prisma.user.findUnique({ where: { username }, select: { id: true } });
  return { username, available: !existing };
}

export async function deactivateAccount(userId: string, password: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw AppError.notFound("User not found");
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) throw AppError.unauthorized("Password ভুল");
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { status: "DELETED" } }),
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  return { message: "Account deactivate হয়েছে" };
}

export async function requestPhoneOtp(userId: string, phone: string) {
  const existing = await prisma.user.findUnique({ where: { phone }, select: { id: true } });
  if (existing && existing.id !== userId) throw AppError.conflict("এই phone অন্য account-এ আছে");
  await issueOtp(phone, "PHONE_VERIFY");
  return { message: "OTP পাঠানো হয়েছে" };
}

export async function verifyPhone(userId: string, phone: string, code: string) {
  await verifyOtp(phone, "PHONE_VERIFY", code);
  const user = await prisma.user.update({
    where: { id: userId },
    data: { phone, phoneVerifiedAt: new Date() },
  });
  return { user: toPublicUser(user) };
}

export async function requestEmailChange(userId: string, newEmail: string) {
  const existing = await prisma.user.findUnique({ where: { email: newEmail }, select: { id: true } });
  if (existing && existing.id !== userId) throw AppError.conflict("এই email অন্য account-এ আছে");
  await issueOtp(newEmail, "EMAIL_VERIFY");
  return { message: "নতুন email-এ OTP পাঠানো হয়েছে" };
}

export async function confirmEmailChange(userId: string, newEmail: string, code: string) {
  await verifyOtp(newEmail, "EMAIL_VERIFY", code);
  const user = await prisma.user.update({
    where: { id: userId },
    data: { email: newEmail, emailVerifiedAt: new Date() },
  });
  return { user: toPublicUser(user) };
}
