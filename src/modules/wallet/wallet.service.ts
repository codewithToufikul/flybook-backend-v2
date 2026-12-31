import type { LedgerType, Prisma, WalletAsset } from "@prisma/client";
import { env } from "../../config/env";
import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { AuthUser } from "../../shared/auth/auth-middleware";
import { emitToUser } from "../../infra/socket/socket";
import { notify } from "../notification/notification.service";
import { browsingCoins } from "./wallet.logic";
import type { z } from "zod";
import type { adminAdjustSchema, transferSchema, withdrawSchema } from "./wallet.schemas";

/**
 * Wallet — ledger-ভিত্তিক। Balance কখনো সরাসরি বসানো যায় না;
 * প্রতিটি পরিবর্তন ledger entry সহ, transaction-এর ভেতরে, conditional update দিয়ে।
 * Coin = পূর্ণ সংখ্যা, Cash = poisa (1 BDT = 100 poisa), float কখনো নয়।
 */
type Tx = Prisma.TransactionClient;

export async function getOrCreateWallet(tx: Tx | typeof prisma, userId: string) {
  return tx.wallet.upsert({ where: { userId }, create: { userId }, update: {} });
}

interface LedgerInput {
  userId: string;
  asset: WalletAsset;
  type: LedgerType;
  amount: number;
  referenceType?: string;
  referenceId?: string;
  idempotencyKey?: string;
  note?: string;
}

/** একমাত্র পথ যাতে balance বদলায়। Negative হলে conditional update fail করে। */
export async function applyLedger(tx: Tx, input: LedgerInput) {
  const wallet = await getOrCreateWallet(tx, input.userId);
  const field = input.asset === "COIN" ? "coinBalance" : "cashBalancePoisa";
  const updated = await tx.wallet.updateMany({
    where: {
      id: wallet.id,
      ...(input.amount < 0 ? { [field]: { gte: -input.amount } } : {}),
    },
    data: { [field]: { increment: input.amount } },
  });
  if (updated.count === 0) throw AppError.badRequest("Insufficient balance");
  const fresh = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id } });
  const entry = await tx.ledgerEntry.create({
    data: {
      walletId: wallet.id,
      asset: input.asset,
      type: input.type,
      amount: input.amount,
      balanceAfter: input.asset === "COIN" ? fresh.coinBalance : fresh.cashBalancePoisa,
      ...(input.referenceType ? { referenceType: input.referenceType } : {}),
      ...(input.referenceId ? { referenceId: input.referenceId } : {}),
      ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
      ...(input.note ? { note: input.note } : {}),
    },
  });
  return { wallet: fresh, entry };
}

function serializeWallet(wallet: Awaited<ReturnType<typeof getOrCreateWallet>>) {
  return {
    coinBalance: wallet.coinBalance,
    cashBalancePoisa: wallet.cashBalancePoisa,
    cashBalanceBdt: wallet.cashBalancePoisa / 100,
    heldCoin: wallet.heldCoin,
    heldCashPoisa: wallet.heldCashPoisa,
    coinValuePoisa: env.COIN_VALUE_POISA,
  };
}

export function walletConfig() {
  return {
    coinValuePoisa: env.COIN_VALUE_POISA,
    browsingCoinsPerMinute: env.BROWSING_COINS_PER_MINUTE_X100 / 100,
    browsingDailyCoinCap: env.BROWSING_DAILY_COIN_CAP,
    orderCoinCapPercent: env.ORDER_COIN_CAP_PERCENT,
    minWithdrawPoisa: env.MIN_WITHDRAW_POISA,
  };
}

export async function getWallet(me: AuthUser) {
  const wallet = await getOrCreateWallet(prisma, me.id);
  return { wallet: serializeWallet(wallet), config: walletConfig() };
}

export async function listLedger(me: AuthUser, limit: number) {
  const wallet = await getOrCreateWallet(prisma, me.id);
  return {
    entries: await prisma.ledgerEntry.findMany({
      where: { walletId: wallet.id },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(limit, 1), 100),
    }),
  };
}

/**
 * Browsing reward: client minutes পাঠায় না। Server শেষ claim থেকে
 * আসল elapsed সময় মাপে, দৈনিক cap সহ। প্রথম claim শুধু baseline বসায়।
 */
export async function claimBrowsingReward(me: AuthUser) {
  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const wallet = await getOrCreateWallet(tx, me.id);
    if (!wallet.lastBrowsingClaimAt) {
      await tx.wallet.update({ where: { id: wallet.id }, data: { lastBrowsingClaimAt: now } });
      return { coinsEarned: 0, wallet };
    }
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const today = await tx.ledgerEntry.aggregate({
      where: { walletId: wallet.id, type: "BROWSING_REWARD", createdAt: { gte: startOfDay } },
      _sum: { amount: true },
    });
    const coins = browsingCoins(
      now.getTime() - wallet.lastBrowsingClaimAt.getTime(),
      env.BROWSING_COINS_PER_MINUTE_X100,
      today._sum.amount ?? 0,
      env.BROWSING_DAILY_COIN_CAP,
    );
    await tx.wallet.update({ where: { id: wallet.id }, data: { lastBrowsingClaimAt: now } });
    if (coins <= 0) return { coinsEarned: 0, wallet: await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id } }) };
    const { wallet: fresh } = await applyLedger(tx, {
      userId: me.id,
      asset: "COIN",
      type: "BROWSING_REWARD",
      amount: coins,
    });
    return { coinsEarned: coins, wallet: fresh };
  });
  return { coinsEarned: result.coinsEarned, wallet: serializeWallet(result.wallet) };
}

export async function transfer(me: AuthUser, input: z.infer<typeof transferSchema>) {
  const receiver = await prisma.user.findFirst({
    where: { username: input.receiverUsername, status: "ACTIVE" },
    select: { id: true, name: true, username: true },
  });
  if (!receiver) throw AppError.notFound("Receiver not found");
  if (receiver.id === me.id) throw AppError.badRequest("Cannot transfer to yourself");
  const existing = await prisma.ledgerEntry.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) throw AppError.conflict("This transfer was already processed");
  const result = await prisma.$transaction(async (tx) => {
    const out = await applyLedger(tx, {
      userId: me.id,
      asset: input.asset,
      type: "TRANSFER_OUT",
      amount: -input.amount,
      referenceType: "transfer",
      referenceId: receiver.id,
      idempotencyKey: input.idempotencyKey,
    });
    await applyLedger(tx, {
      userId: receiver.id,
      asset: input.asset,
      type: "TRANSFER_IN",
      amount: input.amount,
      referenceType: "transfer",
      referenceId: me.id,
    });
    return out;
  });
  emitToUser(receiver.id, "wallet:updated", { asset: input.asset });
  emitToUser(me.id, "wallet:updated", { asset: input.asset });
  await notify({
    userId: receiver.id,
    actorId: me.id,
    type: "SYSTEM",
    title: "Wallet transfer received",
    body: input.asset === "COIN" ? `${input.amount} coins` : `${input.amount / 100} BDT`,
    data: { asset: input.asset },
  }).catch(() => undefined);
  return { wallet: serializeWallet(result.wallet), receiver };
}

export async function requestWithdraw(me: AuthUser, input: z.infer<typeof withdrawSchema>) {
  if (input.amountPoisa < env.MIN_WITHDRAW_POISA) {
    throw AppError.badRequest(`Minimum withdraw is ${env.MIN_WITHDRAW_POISA / 100} BDT`);
  }
  const request = await prisma.$transaction(async (tx) => {
    const created = await tx.withdrawRequest.create({
      data: { userId: me.id, amountPoisa: input.amountPoisa, method: input.method, accountNumber: input.accountNumber },
    });
    await applyLedger(tx, {
      userId: me.id,
      asset: "CASH",
      type: "WITHDRAW_HOLD",
      amount: -input.amountPoisa,
      referenceType: "withdraw",
      referenceId: created.id,
    });
    const wallet = await getOrCreateWallet(tx, me.id);
    await tx.wallet.update({ where: { id: wallet.id }, data: { heldCashPoisa: { increment: input.amountPoisa } } });
    return created;
  });
  return { withdrawRequest: request };
}

export async function listMyWithdraws(me: AuthUser) {
  return {
    withdrawRequests: await prisma.withdrawRequest.findMany({
      where: { userId: me.id },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  };
}

/** Admin review: reject হলে টাকা ফেরত (পুরনো bug-এর উল্টো), transition যাচাই সহ। */
export async function reviewWithdraw(admin: AuthUser, id: string, status: "APPROVED" | "REJECTED" | "PAID", note?: string) {
  const result = await prisma.$transaction(async (tx) => {
    const request = await tx.withdrawRequest.findUnique({ where: { id } });
    if (!request) throw AppError.notFound("Withdraw request not found");
    const allowed: Record<string, string[]> = {
      PENDING: ["APPROVED", "REJECTED"],
      APPROVED: ["PAID", "REJECTED"],
      REJECTED: [],
      PAID: [],
    };
    if (!allowed[request.status]?.includes(status)) {
      throw AppError.conflict(`Cannot move withdraw from ${request.status} to ${status}`);
    }
    const updated = await tx.withdrawRequest.update({
      where: { id },
      data: { status, reviewedById: admin.id, ...(note ? { reviewNote: note } : {}) },
    });
    if (status === "REJECTED") {
      await applyLedger(tx, {
        userId: request.userId,
        asset: "CASH",
        type: "WITHDRAW_REFUND",
        amount: request.amountPoisa,
        referenceType: "withdraw",
        referenceId: id,
      });
    }
    if (status === "REJECTED" || status === "PAID") {
      const wallet = await getOrCreateWallet(tx, request.userId);
      await tx.wallet.update({
        where: { id: wallet.id },
        data: { heldCashPoisa: { decrement: request.amountPoisa } },
      });
      if (status === "PAID") {
        await tx.ledgerEntry.create({
          data: {
            walletId: wallet.id,
            asset: "CASH",
            type: "WITHDRAW_PAID",
            amount: 0,
            balanceAfter: wallet.cashBalancePoisa,
            referenceType: "withdraw",
            referenceId: id,
          },
        });
      }
    }
    await tx.auditLog.create({
      data: {
        actorId: admin.id,
        action: `withdraw.${status.toLowerCase()}`,
        entityType: "withdraw",
        entityId: id,
        metadata: { amountPoisa: request.amountPoisa, userId: request.userId },
      },
    });
    return updated;
  });
  emitToUser(result.userId, "wallet:updated", { withdrawId: id, status });
  await notify({
    userId: result.userId,
    actorId: admin.id,
    type: "SYSTEM",
    title: "Withdraw update",
    body: `Your withdraw request is ${status.toLowerCase()}`,
    data: { withdrawId: id, status },
  }).catch(() => undefined);
  return { withdrawRequest: result };
}

export async function listWithdrawsAdmin(status?: string) {
  return {
    withdrawRequests: await prisma.withdrawRequest.findMany({
      where: status ? { status: status as never } : {},
      include: { user: { select: { id: true, name: true, username: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  };
}

/** Admin adjust: balance বসানো নয়, কারণসহ ledger entry + audit log। */
export async function adminAdjust(admin: AuthUser, input: z.infer<typeof adminAdjustSchema>) {
  const target = await prisma.user.findFirst({ where: { id: input.userId } });
  if (!target) throw AppError.notFound("User not found");
  const result = await prisma.$transaction(async (tx) => {
    const applied = await applyLedger(tx, {
      userId: input.userId,
      asset: input.asset,
      type: "ADMIN_ADJUST",
      amount: input.amount,
      referenceType: "admin",
      referenceId: admin.id,
      note: input.reason,
    });
    await tx.auditLog.create({
      data: {
        actorId: admin.id,
        action: "wallet.adjust",
        entityType: "user",
        entityId: input.userId,
        metadata: { asset: input.asset, amount: input.amount, reason: input.reason },
      },
    });
    return applied;
  });
  emitToUser(input.userId, "wallet:updated", { asset: input.asset });
  return { wallet: serializeWallet(result.wallet) };
}

/** Escrow (Phase 11 freelance-এর জন্য ভিত্তি): hold → release/refund। */
export async function escrowHold(tx: Tx, userId: string, asset: WalletAsset, amount: number, referenceId: string) {
  const { wallet } = await applyLedger(tx, {
    userId, asset, type: "ESCROW_HOLD", amount: -amount, referenceType: "escrow", referenceId,
  });
  await tx.wallet.update({
    where: { id: wallet.id },
    data: asset === "COIN" ? { heldCoin: { increment: amount } } : { heldCashPoisa: { increment: amount } },
  });
}
export async function escrowRelease(tx: Tx, fromUserId: string, toUserId: string, asset: WalletAsset, amount: number, referenceId: string) {
  const fromWallet = await getOrCreateWallet(tx, fromUserId);
  await tx.wallet.update({
    where: { id: fromWallet.id },
    data: asset === "COIN" ? { heldCoin: { decrement: amount } } : { heldCashPoisa: { decrement: amount } },
  });
  await applyLedger(tx, {
    userId: toUserId, asset, type: "ESCROW_RELEASE", amount, referenceType: "escrow", referenceId,
  });
}
export async function escrowRefund(tx: Tx, userId: string, asset: WalletAsset, amount: number, referenceId: string) {
  const wallet = await getOrCreateWallet(tx, userId);
  await tx.wallet.update({
    where: { id: wallet.id },
    data: asset === "COIN" ? { heldCoin: { decrement: amount } } : { heldCashPoisa: { decrement: amount } },
  });
  await applyLedger(tx, {
    userId, asset, type: "ESCROW_REFUND", amount, referenceType: "escrow", referenceId,
  });
}
