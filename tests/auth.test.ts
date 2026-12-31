import { describe, expect, it, vi, beforeEach } from "vitest";

// In-memory fake Prisma — আসল DB ছাড়াই auth flow test
const store = vi.hoisted(() => ({
  users: [] as any[],
  otps: [] as any[],
  refreshTokens: [] as any[],
  auditLogs: [] as any[],
  sentOtps: [] as { identifier: string; purpose: string; code: string }[],
  seq: 0,
}));

vi.mock("../src/infra/db/prisma", () => ({
  prisma: {
    user: {
      findFirst: async ({ where }: any) =>
        store.users.find((u) =>
          where.OR.some((cond: any) =>
            Object.entries(cond).every(([k, v]) => u[k] === v),
          ),
        ) ?? null,
      findUnique: async ({ where }: any) =>
        store.users.find((u) =>
          Object.entries(where).every(([k, v]) => u[k] === v),
        ) ?? null,
      create: async ({ data }: any) => {
        const user = {
          id: `user-${++store.seq}`,
          username: null, phone: null, avatarUrl: null, bio: null,
          role: "USER", status: "ACTIVE",
          emailVerifiedAt: null, phoneVerifiedAt: null, lastLoginAt: null,
          createdAt: new Date(), updatedAt: new Date(),
          ...data,
        };
        store.users.push(user);
        return user;
      },
      update: async ({ where, data }: any) => {
        const user = store.users.find((u) => u.id === where.id);
        Object.assign(user, data);
        return user;
      },
    },
    otpCode: {
      updateMany: async ({ where, data }: any) => {
        store.otps
          .filter((o) => o.identifier === where.identifier && o.purpose === where.purpose && !o.consumedAt)
          .forEach((o) => Object.assign(o, data));
        return { count: 1 };
      },
      create: async ({ data }: any) => {
        const otp = { id: `otp-${++store.seq}`, attempts: 0, consumedAt: null, createdAt: new Date(), ...data };
        store.otps.push(otp);
        return otp;
      },
      findFirst: async ({ where }: any) =>
        [...store.otps].reverse().find(
          (o) => o.identifier === where.identifier && o.purpose === where.purpose && !o.consumedAt,
        ) ?? null,
      update: async ({ where, data }: any) => {
        const otp = store.otps.find((o) => o.id === where.id);
        if (data.attempts?.increment) otp.attempts += data.attempts.increment;
        if (data.consumedAt) otp.consumedAt = data.consumedAt;
        return otp;
      },
    },
    refreshToken: {
      create: async ({ data }: any) => {
        const token = { id: `rt-${++store.seq}`, revokedAt: null, createdAt: new Date(), ...data };
        store.refreshTokens.push(token);
        return token;
      },
      findUnique: async ({ where }: any) => {
        const token = store.refreshTokens.find((t) => t.tokenHash === where.tokenHash);
        if (!token) return null;
        return { ...token, user: store.users.find((u) => u.id === token.userId) };
      },
      update: async ({ where, data }: any) => {
        const token = store.refreshTokens.find((t) => t.id === where.id);
        Object.assign(token, data);
        return token;
      },
      updateMany: async ({ where, data }: any) => {
        store.refreshTokens
          .filter((t) =>
            (where.familyId ? t.familyId === where.familyId : true) &&
            (where.userId ? t.userId === where.userId : true) &&
            (where.tokenHash ? t.tokenHash === where.tokenHash : true) &&
            !t.revokedAt,
          )
          .forEach((t) => Object.assign(t, data));
        return { count: 1 };
      },
    },
    auditLog: {
      create: async ({ data }: any) => {
        store.auditLogs.push(data);
        return data;
      },
    },
  },
  checkDatabase: async () => true,
}));

vi.mock("../src/modules/auth/otp-sender", () => ({
  otpSender: {
    send: async (identifier: string, purpose: string, code: string) => {
      store.sentOtps.push({ identifier, purpose, code });
    },
  },
}));

import * as auth from "../src/modules/auth/auth.service";

const meta = { userAgent: "test", ipAddress: "127.0.0.1" };

beforeEach(() => {
  store.users.length = 0;
  store.otps.length = 0;
  store.refreshTokens.length = 0;
  store.sentOtps.length = 0;
});

describe("auth flow", () => {
  it("register → OTP verify → login → refresh rotation", async () => {
    await auth.register({ name: "Toufikul", email: "a@b.com", password: "secret123" });
    const otp = store.sentOtps.at(-1)?.code as string;
    expect(otp).toMatch(/^\d{6}$/);

    // verify না করে login হবে না
    await expect(auth.login({ email: "a@b.com", password: "secret123" }, meta))
      .rejects.toThrow(/not verified/);

    await auth.verifyEmail("a@b.com", otp);
    const session = await auth.login({ email: "a@b.com", password: "secret123" }, meta);
    expect(session.accessToken).toBeTruthy();
    expect(session.user.email).toBe("a@b.com");

    const rotated = await auth.refresh(session.refreshToken, meta);
    expect(rotated.refreshToken).not.toBe(session.refreshToken);

    // পুরনো token আবার ব্যবহার = reuse, পুরো family বন্ধ
    await expect(auth.refresh(session.refreshToken, meta)).rejects.toThrow(/reuse/);
    await expect(auth.refresh(rotated.refreshToken, meta)).rejects.toThrow(/reuse|Invalid/);
  });

  it("ভুল password ও ভুল OTP reject হয়", async () => {
    await auth.register({ name: "Toufikul", email: "a@b.com", password: "secret123" });
    await expect(auth.verifyEmail("a@b.com", "000000")).rejects.toThrow(/Invalid OTP/);
    const otp = store.sentOtps.at(-1)?.code as string;
    await auth.verifyEmail("a@b.com", otp);
    await expect(auth.login({ email: "a@b.com", password: "wrongpass" }, meta))
      .rejects.toThrow(/Invalid email or password/);
  });

  it("duplicate email register হয় না", async () => {
    await auth.register({ name: "Toufikul", email: "a@b.com", password: "secret123" });
    await expect(
      auth.register({ name: "Other", email: "a@b.com", password: "secret123" }),
    ).rejects.toThrow(/already in use/);
  });

  it("password reset-এ সব session বন্ধ হয়", async () => {
    await auth.register({ name: "Toufikul", email: "a@b.com", password: "secret123" });
    await auth.verifyEmail("a@b.com", store.sentOtps.at(-1)?.code as string);
    const session = await auth.login({ email: "a@b.com", password: "secret123" }, meta);
    await auth.forgotPassword("a@b.com");
    await auth.resetPassword("a@b.com", store.sentOtps.at(-1)?.code as string, "newsecret456");
    await expect(auth.refresh(session.refreshToken, meta)).rejects.toThrow(/reuse|Invalid/);
    const relogin = await auth.login({ email: "a@b.com", password: "newsecret456" }, meta);
    expect(relogin.accessToken).toBeTruthy();
  });
});
