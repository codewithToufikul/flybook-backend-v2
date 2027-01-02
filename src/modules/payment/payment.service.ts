import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { AuthUser } from "../../shared/auth/auth-middleware";
import { applyLedger } from "../wallet/wallet.service";
import { notify } from "../notification/notification.service";
import { epsCheckStatus, epsConfigured, epsInitialize } from "./eps.client";
import { epsAmountPoisa, isEpsSuccess, newMerchantTransactionId } from "./payment.logic";
import { createOrder } from "../marketplace/marketplace.service";
import { env } from "../../config/env";

async function customerInfo(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  return {
    customerName: user?.name ?? "Customer",
    customerEmail: user?.email ?? "customer@flybook.com.bd",
    customerPhone: user?.phone ?? "01700000000",
  };
}

export async function initiateTopup(me: AuthUser, amountPoisa: number) {
  if (!epsConfigured()) throw new AppError(503, "PAYMENT_NOT_CONFIGURED", "Online payment এখনো চালু হয়নি");
  if (amountPoisa < 100) throw AppError.badRequest("কমপক্ষে 1 টাকা top-up করতে হবে");
  const merchantTransactionId = newMerchantTransactionId();
  const payment = await prisma.payment.create({
    data: { userId: me.id, purpose: "WALLET_TOPUP", amountPoisa, merchantTransactionId },
  });
  const init = await epsInitialize({
    merchantTransactionId,
    customerOrderId: payment.id,
    amountPoisa,
    ...(await customerInfo(me.id)),
    customerAddress: "Dhaka, Bangladesh",
    customerCity: "Dhaka",
    productName: "FlyBook Wallet Top-up",
  });
  if (init.providerTransactionId) {
    await prisma.payment.update({ where: { id: payment.id }, data: { providerTransactionId: init.providerTransactionId } });
  }
  return { payment, redirectUrl: init.redirectUrl };
}

export async function initiateOrderPayment(me: AuthUser, orderId: string, mode: "FULL_DUE" | "ADVANCE_DELIVERY") {
  if (!epsConfigured()) throw new AppError(503, "PAYMENT_NOT_CONFIGURED", "Online payment এখনো চালু হয়নি");
  const order = await prisma.order.findFirst({ where: { id: orderId, buyerId: me.id } });
  if (!order) throw AppError.notFound("Order not found");
  if (order.status === "CANCELLED" || order.status === "DELIVERED") throw AppError.conflict("এই order-এ payment করা যাবে না");
  if (order.duePoisa <= 0) throw AppError.conflict("এই order-এর কোনো বাকি নেই");
  const amountPoisa = mode === "ADVANCE_DELIVERY"
    ? Math.min(order.deliveryChargePoisa, order.duePoisa)
    : order.duePoisa;
  if (amountPoisa < 100) throw AppError.badRequest("Online payable amount কমপক্ষে 1 টাকা হতে হবে");
  const merchantTransactionId = newMerchantTransactionId();
  const payment = await prisma.payment.create({
    data: { userId: me.id, purpose: "ORDER_PAYMENT", orderId: order.id, amountPoisa, merchantTransactionId },
  });
  const init = await epsInitialize({
    merchantTransactionId,
    customerOrderId: order.id,
    amountPoisa,
    ...(await customerInfo(me.id)),
    customerPhone: order.shippingPhone,
    customerAddress: order.shippingAddress,
    customerCity: order.shippingDistrict,
    productName: "FlyBook Marketplace Order",
  });
  if (init.providerTransactionId) {
    await prisma.payment.update({ where: { id: payment.id }, data: { providerTransactionId: init.providerTransactionId } });
  }
  return { payment, redirectUrl: init.redirectUrl };
}

export async function getPayment(me: AuthUser, merchantTransactionId: string) {
  const payment = await prisma.payment.findFirst({ where: { merchantTransactionId, userId: me.id } });
  if (!payment) throw AppError.notFound("Payment not found");
  return { payment };
}

/**
 * একমাত্র completion পথ: server নিজে EPS-কে জিজ্ঞেস করে যাচাই করে।
 * Client/callback যাই বলুক, EPS Success না বললে টাকা জমবে না।
 * Idempotent — একই payment দুইবার verify করলে একবারই credit হবে।
 */
export async function verifyPayment(merchantTransactionId: string) {
  const payment = await prisma.payment.findUnique({ where: { merchantTransactionId } });
  if (!payment) throw AppError.notFound("Payment not found");
  if (payment.status === "PAID") {
    // আগেরবার order তৈরি ব্যর্থ হলে এখন আবার চেষ্টা, না পারলে wallet-এ ফেরত
    if (payment.orderData && !payment.orderId) {
      const orderId = await createOrderFromPayment(payment).catch(() => null);
      if (orderId) return { payment, alreadyPaid: true, orderId };
      await refundPaymentToWallet(payment);
    }
    return { payment, alreadyPaid: true };
  }
  if (payment.status === "CANCELLED" || payment.status === "FAILED") return { payment, alreadyPaid: false };

  const epsData = await epsCheckStatus(merchantTransactionId);
  if (!isEpsSuccess(epsData)) {
    return { payment, alreadyPaid: false, verified: false };
  }
  const paidPoisa = epsAmountPoisa(epsData);
  if (paidPoisa !== null && paidPoisa !== payment.amountPoisa) {
    const failed = await prisma.payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
    return { payment: failed, alreadyPaid: false, verified: false, amountMismatch: true };
  }

  const updated = await prisma.$transaction(async (tx) => {
    const claimed = await tx.payment.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: { status: "PAID", verifiedAt: new Date() },
    });
    if (claimed.count === 0) {
      return tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
    }
    if (payment.purpose === "WALLET_TOPUP") {
      await applyLedger(tx, {
        userId: payment.userId, asset: "CASH", type: "PAYMENT_TOPUP",
        amount: payment.amountPoisa, referenceType: "payment", referenceId: payment.id,
      });
    } else if (payment.orderData) {
      // payment সফল — এখনই order তৈরি (পুরনো flow)
      return tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
    } else if (payment.orderId) {
      const order = await tx.order.findUnique({ where: { id: payment.orderId } });
      if (order && order.status !== "CANCELLED") {
        const duePoisa = Math.max(0, order.duePoisa - payment.amountPoisa);
        await tx.order.update({
          where: { id: order.id },
          data: {
            duePoisa,
            paymentMethod: "EPS",
            paymentStatus: duePoisa === 0 ? "PAID" : "ADVANCE_PAID",
          },
        });
      }
    }
    return tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
  });

  let createdOrderId: string | undefined;
  if (payment.orderData && !payment.orderId) {
    const orderId = await createOrderFromPayment(payment).catch(() => null);
    if (orderId) {
      createdOrderId = orderId;
    } else {
      // order তৈরি না হলে টাকা wallet-এ ফেরত — টাকা হারাবে না
      await refundPaymentToWallet(payment);
    }
  }

  await notify({
    userId: payment.userId, type: "SYSTEM",
    title: "Payment successful",
    body: payment.purpose === "WALLET_TOPUP" ? "Wallet-এ টাকা যোগ হয়েছে" : "Order payment সম্পন্ন হয়েছে",
    data: { paymentId: payment.id },
  }).catch(() => undefined);
  return { payment: updated, alreadyPaid: false, verified: true, ...(createdOrderId ? { orderId: createdOrderId } : {}) };
}

export async function markPaymentResult(merchantTransactionId: string, result: string) {
  if (result !== "failed" && result !== "cancelled") return;
  await prisma.payment.updateMany({
    where: { merchantTransactionId, status: "PENDING" },
    data: { status: result === "failed" ? "FAILED" : "CANCELLED" },
  });
}

/**
 * পুরনো flow (সিদ্ধান্ত 2 Jan 2027): আগে payment, সফল হলেই order তৈরি।
 * Order-এর তথ্য payment-এ জমা থাকে; verify সফল হলে createOrder চলে।
 */
export async function initiateOrderCheckout(
  me: AuthUser,
  input: {
    items: { productId: string; quantity: number; selectedSize?: string; selectedColor?: string }[];
    addressId?: string;
    shipping?: { name: string; phone: string; district: string; address: string };
    coinsUsed: number;
    useCashWallet: boolean;
    mode: "FULL_DUE" | "ADVANCE_DELIVERY";
  },
) {
  if (!epsConfigured()) throw new AppError(503, "PAYMENT_NOT_CONFIGURED", "Online payment এখনো চালু হয়নি");
  let subtotalPoisa = 0;
  for (const item of input.items) {
    const product = await prisma.product.findFirst({
      where: { id: item.productId, deletedAt: null, status: "ACTIVE" },
    });
    if (!product) throw AppError.notFound(`Product not found: ${item.productId}`);
    if (product.stock < item.quantity) throw AppError.badRequest(`Insufficient stock for ${product.title}`);
    subtotalPoisa += (product.discountPricePoisa ?? product.pricePoisa) * item.quantity;
  }
  const totalPoisa = subtotalPoisa + env.DELIVERY_CHARGE_POISA;
  const coinValuePoisa = input.coinsUsed * env.COIN_VALUE_POISA;
  let cashWalletPoisa = 0;
  if (input.useCashWallet) {
    const wallet = await prisma.wallet.findUnique({ where: { userId: me.id } });
    cashWalletPoisa = Math.min(wallet?.cashBalancePoisa ?? 0, totalPoisa - coinValuePoisa);
  }
  const duePoisa = totalPoisa - coinValuePoisa - cashWalletPoisa;
  if (duePoisa <= 0) throw AppError.conflict("Online payment লাগবে না, সরাসরি order করা যাবে");
  const amountPoisa = input.mode === "ADVANCE_DELIVERY"
    ? Math.min(env.DELIVERY_CHARGE_POISA, duePoisa)
    : duePoisa;
  const merchantTransactionId = newMerchantTransactionId();
  const payment = await prisma.payment.create({
    data: {
      userId: me.id,
      purpose: "ORDER_PAYMENT",
      amountPoisa,
      merchantTransactionId,
      orderData: input as never,
    },
  });
  const init = await epsInitialize({
    merchantTransactionId,
    customerOrderId: payment.id,
    amountPoisa,
    ...(await customerInfo(me.id)),
    customerAddress: input.shipping?.address ?? "Dhaka, Bangladesh",
    customerCity: input.shipping?.district ?? "Dhaka",
    productName: "FlyBook Order",
  });
  if (init.providerTransactionId) {
    await prisma.payment.update({ where: { id: payment.id }, data: { providerTransactionId: init.providerTransactionId } });
  }
  return { payment, redirectUrl: init.redirectUrl };
}

async function createOrderFromPayment(payment: { id: string; userId: string; amountPoisa: number; orderData: unknown }) {
  const data = payment.orderData as {
    items: { productId: string; quantity: number; selectedSize?: string; selectedColor?: string }[];
    addressId?: string;
    shipping?: { name: string; phone: string; district: string; address: string };
    coinsUsed: number;
    useCashWallet: boolean;
  };
  const result = await createOrder({ id: payment.userId, role: "USER" }, data as never, payment.amountPoisa);
  await prisma.payment.update({ where: { id: payment.id }, data: { orderId: result.order.id } });
  return result.order.id;
}

async function refundPaymentToWallet(payment: { id: string; userId: string; amountPoisa: number }) {
  const already = await prisma.ledgerEntry.findUnique({
    where: { idempotencyKey: `payment-refund-${payment.id}` },
  }).catch(() => null);
  if (already) return;
  await prisma.$transaction(async (tx) => {
    await applyLedger(tx, {
      userId: payment.userId, asset: "CASH", type: "ORDER_REFUND",
      amount: payment.amountPoisa, referenceType: "payment", referenceId: payment.id,
      idempotencyKey: `payment-refund-${payment.id}`,
    });
  });
  await notify({
    userId: payment.userId, type: "SYSTEM",
    title: "Payment ফেরত দেওয়া হয়েছে",
    body: "Order তৈরি করা যায়নি, টাকা তোমার wallet-এ ফেরত দেওয়া হয়েছে",
    data: { paymentId: payment.id },
  }).catch(() => undefined);
}
