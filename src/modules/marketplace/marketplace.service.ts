import type { Prisma } from "@prisma/client";
import { env } from "../../config/env";
import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { AuthUser } from "../../shared/auth/auth-middleware";
import { isAdminRole } from "../../shared/auth/permissions";
import { stripUndefined } from "../../shared/utils/strip-undefined";
import { applyLedger } from "../wallet/wallet.service";
import { notify } from "../notification/notification.service";
import { canTransition, isValidCoinAmount, maxCoinsForOrder } from "./marketplace.logic";
import type { z } from "zod";
import type {
  addressSchema, bannerSchema, cartAddSchema, categorySchema, createOrderSchema,
  productSchema, reviewSchema, sellerRequestSchema, shopPostSchema, shopProductSchema, shopSchema,
} from "./marketplace.schemas";

const sellerPublic = { id: true, name: true, username: true, avatarUrl: true } as const;

// ---------- Category ----------
export async function listCategories() {
  return { categories: await prisma.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }) };
}
export async function createCategory(input: z.infer<typeof categorySchema>) {
  return { category: await prisma.category.create({ data: stripUndefined(input) }) };
}
export async function updateCategory(id: string, input: Partial<z.infer<typeof categorySchema>>) {
  return { category: await prisma.category.update({ where: { id }, data: stripUndefined(input) }) };
}
export async function deleteCategory(id: string) {
  await prisma.category.delete({ where: { id } });
  return { deleted: true };
}

// ---------- Seller ----------
export async function requestSeller(me: AuthUser, input: z.infer<typeof sellerRequestSchema>) {
  const existing = await prisma.sellerProfile.findUnique({ where: { userId: me.id } });
  if (existing && existing.status !== "REJECTED") throw AppError.conflict("Seller profile already exists");
  const profile = existing
    ? await prisma.sellerProfile.update({ where: { userId: me.id }, data: { ...stripUndefined(input), status: "PENDING" } })
    : await prisma.sellerProfile.create({ data: { userId: me.id, ...stripUndefined(input) } });
  return { sellerProfile: profile };
}
export async function mySellerProfile(me: AuthUser) {
  return { sellerProfile: await prisma.sellerProfile.findUnique({ where: { userId: me.id } }) };
}
export async function updateSellerProfile(me: AuthUser, input: Partial<z.infer<typeof sellerRequestSchema>>) {
  const existing = await prisma.sellerProfile.findUnique({ where: { userId: me.id } });
  if (!existing) throw AppError.notFound("Seller profile not found");
  return { sellerProfile: await prisma.sellerProfile.update({ where: { userId: me.id }, data: stripUndefined(input) }) };
}
export async function listSellerRequests(status?: string) {
  return {
    sellerProfiles: await prisma.sellerProfile.findMany({
      where: status ? { status: status as never } : {},
      include: { user: { select: sellerPublic } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  };
}
export async function reviewSeller(admin: AuthUser, id: string, status: "APPROVED" | "REJECTED" | "SUSPENDED") {
  const profile = await prisma.sellerProfile.update({ where: { id }, data: { status } });
  await notify({
    userId: profile.userId, actorId: admin.id, type: "SYSTEM",
    title: "Seller status update", body: `Your seller profile is ${status.toLowerCase()}`,
  }).catch(() => undefined);
  return { sellerProfile: profile };
}
async function assertApprovedSeller(me: AuthUser): Promise<void> {
  if (isAdminRole(me.role)) return;
  const profile = await prisma.sellerProfile.findUnique({ where: { userId: me.id } });
  if (!profile || profile.status !== "APPROVED") throw AppError.forbidden("Approved seller account required");
}

// ---------- Product ----------
export async function listProducts(query: { search?: string; categoryId?: string; featured?: boolean; limit: number }) {
  return {
    products: await prisma.product.findMany({
      where: {
        status: "ACTIVE",
        deletedAt: null,
        stock: { gt: 0 },
        seller: { sellerProfile: { status: "APPROVED" } },
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
        ...(query.featured ? { isFeatured: true } : {}),
        ...(query.search
          ? { OR: [
              { title: { contains: query.search, mode: "insensitive" } },
              { description: { contains: query.search, mode: "insensitive" } },
            ] }
          : {}),
      },
      include: { seller: { select: sellerPublic }, category: true },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(query.limit, 1), 100),
    }),
  };
}
export async function getProduct(id: string) {
  const product = await prisma.product.findFirst({
    where: { id, deletedAt: null, status: "ACTIVE", seller: { sellerProfile: { status: "APPROVED" } } },
    include: { seller: { select: sellerPublic }, category: true },
  });
  if (!product) throw AppError.notFound("Product not found");
  return { product };
}
export async function createProduct(me: AuthUser, input: z.infer<typeof productSchema>) {
  await assertApprovedSeller(me);
  const product = await prisma.product.create({
    data: stripUndefined({ ...input, sellerId: me.id }) as Prisma.ProductUncheckedCreateInput,
  });
  return { product };
}
export async function updateProduct(me: AuthUser, id: string, input: Partial<z.infer<typeof productSchema>> & { status?: "ACTIVE" | "INACTIVE"; isFeatured?: boolean }) {
  const product = await prisma.product.findFirst({ where: { id, deletedAt: null } });
  if (!product) throw AppError.notFound("Product not found");
  if (product.sellerId !== me.id && !isAdminRole(me.role)) throw AppError.forbidden("Not your product");
  if (input.isFeatured !== undefined && !isAdminRole(me.role)) throw AppError.forbidden("Only admin can feature products");
  return { product: await prisma.product.update({ where: { id }, data: stripUndefined(input) as Prisma.ProductUncheckedUpdateInput }) };
}
export async function deleteProduct(me: AuthUser, id: string) {
  const product = await prisma.product.findFirst({ where: { id, deletedAt: null } });
  if (!product) throw AppError.notFound("Product not found");
  if (product.sellerId !== me.id && !isAdminRole(me.role)) throw AppError.forbidden("Not your product");
  await prisma.product.update({ where: { id }, data: { deletedAt: new Date(), status: "INACTIVE" } });
  return { deleted: true };
}
export async function myProducts(me: AuthUser) {
  return { products: await prisma.product.findMany({ where: { sellerId: me.id, deletedAt: null }, orderBy: { createdAt: "desc" } }) };
}
export async function reviewProduct(me: AuthUser, productId: string, input: z.infer<typeof reviewSchema>) {
  const product = await prisma.product.findFirst({ where: { id: productId, deletedAt: null } });
  if (!product) throw AppError.notFound("Product not found");
  const review = await prisma.$transaction(async (tx) => {
    const created = await tx.productReview.upsert({
      where: { productId_userId: { productId, userId: me.id } },
      create: { productId, userId: me.id, rating: input.rating, ...(input.comment ? { comment: input.comment } : {}) },
      update: { rating: input.rating, ...(input.comment ? { comment: input.comment } : {}) },
    });
    const agg = await tx.productReview.aggregate({ where: { productId }, _avg: { rating: true }, _count: true });
    await tx.product.update({
      where: { id: productId },
      data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count },
    });
    return created;
  });
  return { review };
}

// ---------- Cart ----------
export async function getCart(me: AuthUser) {
  const items = await prisma.cartItem.findMany({
    where: { userId: me.id },
    include: { product: { include: { seller: { select: sellerPublic } } } },
    orderBy: { createdAt: "asc" },
  });
  const subtotalPoisa = items.reduce(
    (sum, item) => sum + (item.product.discountPricePoisa ?? item.product.pricePoisa) * item.quantity, 0,
  );
  return { items, subtotalPoisa, deliveryChargePoisa: env.DELIVERY_CHARGE_POISA };
}
export async function addToCart(me: AuthUser, input: z.infer<typeof cartAddSchema>) {
  const product = await prisma.product.findFirst({ where: { id: input.productId, deletedAt: null, status: "ACTIVE" } });
  if (!product) throw AppError.notFound("Product not found");
  const existing = await prisma.cartItem.findFirst({
    where: {
      userId: me.id,
      productId: input.productId,
      selectedSize: input.selectedSize ?? null,
      selectedColor: input.selectedColor ?? null,
    },
  });
  const item = existing
    ? await prisma.cartItem.update({ where: { id: existing.id }, data: { quantity: { increment: input.quantity } } })
    : await prisma.cartItem.create({
        data: stripUndefined({ userId: me.id, ...input }) as Prisma.CartItemUncheckedCreateInput,
      });
  return { item };
}
export async function updateCartItem(me: AuthUser, id: string, quantity: number) {
  const item = await prisma.cartItem.findFirst({ where: { id, userId: me.id } });
  if (!item) throw AppError.notFound("Cart item not found");
  if (quantity <= 0) {
    await prisma.cartItem.delete({ where: { id } });
    return { deleted: true };
  }
  return { item: await prisma.cartItem.update({ where: { id }, data: { quantity } }) };
}
export async function removeCartItem(me: AuthUser, id: string) {
  const result = await prisma.cartItem.deleteMany({ where: { id, userId: me.id } });
  if (result.count === 0) throw AppError.notFound("Cart item not found");
  return { deleted: true };
}

// ---------- Address ----------
export async function listAddresses(me: AuthUser) {
  return { addresses: await prisma.address.findMany({ where: { userId: me.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] }) };
}
export async function createAddress(me: AuthUser, input: z.infer<typeof addressSchema>) {
  const address = await prisma.$transaction(async (tx) => {
    if (input.isDefault) await tx.address.updateMany({ where: { userId: me.id }, data: { isDefault: false } });
    return tx.address.create({ data: stripUndefined({ userId: me.id, ...input }) as Prisma.AddressUncheckedCreateInput });
  });
  return { address };
}
export async function updateAddress(me: AuthUser, id: string, input: Partial<z.infer<typeof addressSchema>>) {
  const existing = await prisma.address.findFirst({ where: { id, userId: me.id } });
  if (!existing) throw AppError.notFound("Address not found");
  const address = await prisma.$transaction(async (tx) => {
    if (input.isDefault) await tx.address.updateMany({ where: { userId: me.id }, data: { isDefault: false } });
    return tx.address.update({ where: { id }, data: stripUndefined(input) });
  });
  return { address };
}
export async function deleteAddress(me: AuthUser, id: string) {
  const result = await prisma.address.deleteMany({ where: { id, userId: me.id } });
  if (result.count === 0) throw AppError.notFound("Address not found");
  return { deleted: true };
}

// ---------- Order ----------
export async function createOrder(me: AuthUser, input: z.infer<typeof createOrderSchema>, epsPaidPoisa = 0) {
  const order = await prisma.$transaction(async (tx) => {
    let shipping = input.shipping;
    if (input.addressId) {
      const address = await tx.address.findFirst({ where: { id: input.addressId, userId: me.id } });
      if (!address) throw AppError.notFound("Address not found");
      shipping = { name: address.fullName, phone: address.phone, district: address.district, address: address.fullAddress };
    }
    if (!shipping) throw AppError.badRequest("Shipping address required");

    const lines: { product: NonNullable<Awaited<ReturnType<typeof tx.product.findFirst>>>; quantity: number; selectedSize?: string; selectedColor?: string; pricePoisa: number }[] = [];
    for (const item of input.items) {
      const product = await tx.product.findFirst({ where: { id: item.productId, deletedAt: null, status: "ACTIVE" } });
      if (!product) throw AppError.notFound(`Product not found: ${item.productId}`);
      if (product.stock < item.quantity) throw AppError.badRequest(`Insufficient stock for ${product.title}`);
      lines.push({
        product,
        quantity: item.quantity,
        ...(item.selectedSize ? { selectedSize: item.selectedSize } : {}),
        ...(item.selectedColor ? { selectedColor: item.selectedColor } : {}),
        pricePoisa: product.discountPricePoisa ?? product.pricePoisa,
      });
    }
    const subtotalPoisa = lines.reduce((sum, l) => sum + l.pricePoisa * l.quantity, 0);
    const deliveryChargePoisa = env.DELIVERY_CHARGE_POISA;
    const maxCoins = maxCoinsForOrder(
      lines.map((l) => ({ pricePoisa: l.pricePoisa, quantity: l.quantity, coinUsagePercent: l.product.coinUsagePercent })),
      env.ORDER_COIN_CAP_PERCENT,
      env.COIN_VALUE_POISA,
    );
    if (!isValidCoinAmount(input.coinsUsed, maxCoins)) {
      throw AppError.badRequest(`Coins must be a multiple of 100 and at most ${maxCoins} for this order`);
    }
    const coinValuePoisa = input.coinsUsed * env.COIN_VALUE_POISA;
    const totalPoisa = subtotalPoisa + deliveryChargePoisa;
    let cashWalletPoisa = 0;
    if (input.useCashWallet) {
      const wallet = await tx.wallet.findUnique({ where: { userId: me.id } });
      cashWalletPoisa = Math.min(wallet?.cashBalancePoisa ?? 0, totalPoisa - coinValuePoisa);
    }
    const duePoisa = Math.max(0, totalPoisa - coinValuePoisa - cashWalletPoisa - epsPaidPoisa);

    const created = await tx.order.create({
      data: {
        buyerId: me.id,
        ...(input.addressId ? { addressId: input.addressId } : {}),
        shippingName: shipping.name,
        shippingPhone: shipping.phone,
        shippingDistrict: shipping.district,
        shippingAddress: shipping.address,
        subtotalPoisa,
        deliveryChargePoisa,
        coinsUsed: input.coinsUsed,
        coinValuePoisa,
        cashWalletPoisa,
        totalPoisa,
        duePoisa,
        paymentMethod: epsPaidPoisa > 0 ? "EPS" : duePoisa === 0 ? "CASH_WALLET" : "COD",
        paymentStatus: duePoisa === 0 ? "PAID" : epsPaidPoisa > 0 ? "ADVANCE_PAID" : "PENDING",
        items: {
          create: lines.map((l) => ({
            productId: l.product.id,
            sellerId: l.product.sellerId,
            title: l.product.title,
            pricePoisa: l.pricePoisa,
            quantity: l.quantity,
            ...(l.selectedSize ? { selectedSize: l.selectedSize } : {}),
            ...(l.selectedColor ? { selectedColor: l.selectedColor } : {}),
          })),
        },
      },
      include: { items: true },
    });

    for (const line of lines) {
      const decremented = await tx.product.updateMany({
        where: { id: line.product.id, stock: { gte: line.quantity } },
        data: { stock: { decrement: line.quantity }, soldCount: { increment: line.quantity } },
      });
      if (decremented.count === 0) throw AppError.badRequest(`Insufficient stock for ${line.product.title}`);
    }
    if (input.coinsUsed > 0) {
      await applyLedger(tx, {
        userId: me.id, asset: "COIN", type: "ORDER_PAYMENT", amount: -input.coinsUsed,
        referenceType: "order", referenceId: created.id,
      });
    }
    if (cashWalletPoisa > 0) {
      await applyLedger(tx, {
        userId: me.id, asset: "CASH", type: "ORDER_PAYMENT", amount: -cashWalletPoisa,
        referenceType: "order", referenceId: created.id,
      });
    }
    await tx.cartItem.deleteMany({ where: { userId: me.id, productId: { in: lines.map((l) => l.product.id) } } });
    return created;
  });

  const sellerIds = [...new Set(order.items.map((i) => i.sellerId))];
  for (const sellerId of sellerIds) {
    await notify({
      userId: sellerId, actorId: me.id, type: "SYSTEM",
      title: "New order", body: "You have a new order", data: { orderId: order.id },
    }).catch(() => undefined);
  }
  return { order };
}

export async function myOrders(me: AuthUser) {
  return {
    orders: await prisma.order.findMany({
      where: { buyerId: me.id },
      include: { items: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  };
}
export async function getOrder(me: AuthUser, id: string) {
  const order = await prisma.order.findUnique({ where: { id }, include: { items: true } });
  if (!order) throw AppError.notFound("Order not found");
  const isSeller = order.items.some((i) => i.sellerId === me.id);
  if (order.buyerId !== me.id && !isSeller && !isAdminRole(me.role)) throw AppError.notFound("Order not found");
  return { order };
}
export async function sellerOrders(me: AuthUser) {
  return {
    items: await prisma.orderItem.findMany({
      where: { sellerId: me.id },
      include: { order: { select: { id: true, shippingName: true, shippingPhone: true, shippingDistrict: true, shippingAddress: true, paymentStatus: true, status: true, createdAt: true } } },
      orderBy: { order: { createdAt: "desc" } },
      take: 100,
    }),
  };
}

async function creditSellerEarning(tx: Prisma.TransactionClient, itemId: string): Promise<void> {
  const item = await tx.orderItem.findUnique({ where: { id: itemId } });
  if (!item || item.earningCreditedAt) return;
  const gross = item.pricePoisa * item.quantity;
  const commission = Math.floor((gross * env.SELLER_COMMISSION_PERCENT) / 100);
  await applyLedger(tx, {
    userId: item.sellerId, asset: "CASH", type: "SELLER_EARNING", amount: gross - commission,
    referenceType: "order_item", referenceId: item.id,
  });
  await tx.orderItem.update({ where: { id: itemId }, data: { earningCreditedAt: new Date() } });
}

async function refundOrder(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
  const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order || order.refundedAt) return;
  if (order.coinsUsed > 0) {
    await applyLedger(tx, {
      userId: order.buyerId, asset: "COIN", type: "ORDER_REFUND", amount: order.coinsUsed,
      referenceType: "order", referenceId: order.id,
    });
  }
  if (order.cashWalletPoisa > 0) {
    await applyLedger(tx, {
      userId: order.buyerId, asset: "CASH", type: "ORDER_REFUND", amount: order.cashWalletPoisa,
      referenceType: "order", referenceId: order.id,
    });
  }
  // EPS দিয়ে pay করা টাকা cash wallet-এ ফেরত
  const epsPaid = await tx.payment.aggregate({
    where: { orderId: order.id, status: "PAID" },
    _sum: { amountPoisa: true },
  });
  if ((epsPaid._sum.amountPoisa ?? 0) > 0) {
    await applyLedger(tx, {
      userId: order.buyerId, asset: "CASH", type: "ORDER_REFUND", amount: epsPaid._sum.amountPoisa as number,
      referenceType: "order-eps-refund", referenceId: order.id,
    });
  }
  for (const item of order.items) {
    if (item.productId) {
      await tx.product.updateMany({
        where: { id: item.productId },
        data: { stock: { increment: item.quantity }, soldCount: { decrement: item.quantity } },
      });
    }
  }
  await tx.order.update({ where: { id: orderId }, data: { refundedAt: new Date(), paymentStatus: "REFUNDED" } });
}

/** Seller নিজের item-এর status বদলায়; সব item এক হলে order status-ও মেলে। */
export async function updateOrderItemStatus(me: AuthUser, itemId: string, status: string) {
  const result = await prisma.$transaction(async (tx) => {
    const item = await tx.orderItem.findUnique({ where: { id: itemId }, include: { order: true } });
    if (!item) throw AppError.notFound("Order item not found");
    // সিদ্ধান্ত (2 Jan 2027): coin order-এ delivery charge advance (EPS) না দিলে process শুরু হবে না
    if (
      status === "PROCESSING" &&
      item.order.coinsUsed > 0 &&
      item.order.duePoisa > 0 &&
      item.order.paymentStatus === "PENDING"
    ) {
      throw AppError.badRequest("Coin order-এ আগে delivery charge advance pay করতে হবে");
    }
    if (item.sellerId !== me.id && !isAdminRole(me.role)) throw AppError.forbidden("Not your order item");
    if (!canTransition(item.status, status)) throw AppError.conflict(`Cannot move item from ${item.status} to ${status}`);
    const updated = await tx.orderItem.update({ where: { id: itemId }, data: { status: status as never } });
    if (status === "DELIVERED") await creditSellerEarning(tx, itemId);
    const siblings = await tx.orderItem.findMany({ where: { orderId: item.orderId } });
    if (siblings.every((s) => s.status === status)) {
      await tx.order.update({
        where: { id: item.orderId },
        data: {
          status: status as never,
          ...(status === "DELIVERED" ? { paymentStatus: "PAID" as const, duePoisa: 0 } : {}),
        },
      });
      if (status === "CANCELLED") await refundOrder(tx, item.orderId);
    } else if (item.order.status === "PENDING") {
      await tx.order.update({ where: { id: item.orderId }, data: { status: "PROCESSING" } });
    }
    return { item: updated, buyerId: item.order.buyerId, orderId: item.orderId };
  });
  await notify({
    userId: result.buyerId, actorId: me.id, type: "SYSTEM",
    title: "Order update", body: `Your order item is ${status.toLowerCase().replace(/_/g, " ")}`,
    data: { orderId: result.orderId },
  }).catch(() => undefined);
  return { item: result.item };
}

/** Buyer নিজের order cancel করতে পারে শুধু PENDING অবস্থায়। */
export async function cancelOrder(me: AuthUser, id: string) {
  const order = await prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({ where: { id } });
    if (!existing) throw AppError.notFound("Order not found");
    if (existing.buyerId !== me.id && !isAdminRole(me.role)) throw AppError.notFound("Order not found");
    if (existing.status !== "PENDING" && !isAdminRole(me.role)) {
      throw AppError.conflict("Only pending orders can be cancelled");
    }
    if (!canTransition(existing.status, "CANCELLED")) throw AppError.conflict(`Cannot cancel a ${existing.status} order`);
    await tx.orderItem.updateMany({ where: { orderId: id }, data: { status: "CANCELLED" } });
    const updated = await tx.order.update({ where: { id }, data: { status: "CANCELLED" } });
    await refundOrder(tx, id);
    return updated;
  });
  return { order };
}

export async function adminOrders(status?: string) {
  return {
    orders: await prisma.order.findMany({
      where: status ? { status: status as never } : {},
      include: { items: true, buyer: { select: sellerPublic } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  };
}

// ---------- Banner ----------
export async function listBanners(placement: string) {
  return {
    banners: await prisma.banner.findMany({
      where: { placement, status: "APPROVED" },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    }),
  };
}
export async function requestBanner(me: AuthUser, input: z.infer<typeof bannerSchema>) {
  return { banner: await prisma.banner.create({ data: stripUndefined({ userId: me.id, ...input }) as Prisma.BannerUncheckedCreateInput }) };
}
export async function createAdminBanner(input: z.infer<typeof bannerSchema>) {
  return { banner: await prisma.banner.create({ data: { ...stripUndefined(input), status: "APPROVED" } as Prisma.BannerUncheckedCreateInput }) };
}
export async function listBannerRequests() {
  return { banners: await prisma.banner.findMany({ orderBy: { createdAt: "desc" }, take: 100 }) };
}
export async function reviewBanner(id: string, status: "APPROVED" | "REJECTED") {
  return { banner: await prisma.banner.update({ where: { id }, data: { status } }) };
}

// ---------- Shop ----------
export async function listShops(district?: string) {
  return {
    shops: await prisma.shop.findMany({
      where: { deletedAt: null, status: "APPROVED", ...(district ? { district } : {}) },
      include: { owner: { select: sellerPublic } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  };
}
export async function getShop(id: string) {
  const shop = await prisma.shop.findFirst({
    where: { id, deletedAt: null, status: "APPROVED" },
    include: { owner: { select: sellerPublic }, products: true, posts: { orderBy: { createdAt: "desc" } } },
  });
  if (!shop) throw AppError.notFound("Shop not found");
  return { shop };
}
export async function createShop(me: AuthUser, input: z.infer<typeof shopSchema>) {
  return { shop: await prisma.shop.create({ data: stripUndefined({ ownerId: me.id, ...input }) as Prisma.ShopUncheckedCreateInput }) };
}
async function assertShopOwner(me: AuthUser, shopId: string) {
  const shop = await prisma.shop.findFirst({ where: { id: shopId, deletedAt: null } });
  if (!shop) throw AppError.notFound("Shop not found");
  if (shop.ownerId !== me.id && !isAdminRole(me.role)) throw AppError.forbidden("Not your shop");
  return shop;
}
export async function updateShop(me: AuthUser, id: string, input: Partial<z.infer<typeof shopSchema>>) {
  await assertShopOwner(me, id);
  return { shop: await prisma.shop.update({ where: { id }, data: stripUndefined(input) }) };
}
export async function deleteShop(me: AuthUser, id: string) {
  await assertShopOwner(me, id);
  await prisma.shop.update({ where: { id }, data: { deletedAt: new Date() } });
  return { deleted: true };
}
export async function addShopProduct(me: AuthUser, shopId: string, input: z.infer<typeof shopProductSchema>) {
  await assertShopOwner(me, shopId);
  return { shopProduct: await prisma.shopProduct.create({ data: stripUndefined({ shopId, ...input }) as Prisma.ShopProductUncheckedCreateInput }) };
}
export async function addShopPost(me: AuthUser, shopId: string, input: z.infer<typeof shopPostSchema>) {
  await assertShopOwner(me, shopId);
  return { shopPost: await prisma.shopPost.create({ data: stripUndefined({ shopId, ...input }) as Prisma.ShopPostUncheckedCreateInput }) };
}

// ---------- Phase 17 gap fix ----------
export async function getCategory(id: string) {
  const category = await prisma.category.findUnique({ where: { id } });
  if (!category) throw AppError.notFound("Category not found");
  return { category };
}
export async function topRatedProducts() {
  return {
    products: await prisma.product.findMany({
      where: { status: "ACTIVE", deletedAt: null, stock: { gt: 0 }, ratingAvg: { gte: 4.5 } },
      include: { seller: { select: sellerPublic }, category: true },
      orderBy: [{ ratingAvg: "desc" }, { ratingCount: "desc" }],
      take: 20,
    }),
  };
}
export async function highDiscountProducts() {
  const products = await prisma.product.findMany({
    where: { status: "ACTIVE", deletedAt: null, stock: { gt: 0 }, discountPricePoisa: { not: null } },
    include: { seller: { select: sellerPublic }, category: true },
    take: 100,
  });
  const sorted = products
    .map((p) => ({ ...p, discountPercent: p.pricePoisa > 0 ? Math.round(((p.pricePoisa - (p.discountPricePoisa ?? p.pricePoisa)) / p.pricePoisa) * 100) : 0 }))
    .sort((a, b) => b.discountPercent - a.discountPercent)
    .slice(0, 5);
  return { products: sorted };
}
export async function mostPopularCategories() {
  const grouped = await prisma.product.groupBy({
    by: ["categoryId"],
    where: { status: "ACTIVE", deletedAt: null, categoryId: { not: null } },
    _count: { _all: true },
    _sum: { soldCount: true },
    orderBy: { _sum: { soldCount: "desc" } },
    take: 10,
  });
  const categories = await prisma.category.findMany({
    where: { id: { in: grouped.map((g) => g.categoryId as string) } },
  });
  return {
    categories: grouped.map((g) => ({
      category: categories.find((c) => c.id === g.categoryId) ?? null,
      productCount: g._count._all,
      soldCount: g._sum.soldCount ?? 0,
    })),
  };
}
export async function adminProducts() {
  return {
    products: await prisma.product.findMany({
      include: { seller: { select: sellerPublic }, category: true },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
  };
}
export async function listProductReviews(productId: string) {
  return {
    reviews: await prisma.productReview.findMany({
      where: { productId },
      include: { user: { select: sellerPublic } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  };
}
export async function sellerCheck(userId: string) {
  const profile = await prisma.sellerProfile.findUnique({ where: { userId } });
  return {
    isSeller: profile?.status === "APPROVED",
    status: profile?.status ?? null,
    businessName: profile?.businessName ?? null,
  };
}
export async function sellerEarnings(me: AuthUser) {
  const items = await prisma.orderItem.findMany({
    where: { sellerId: me.id, status: "DELIVERED" },
    take: 200,
  });
  const totalEarnedPoisa = items.reduce((sum, item) => sum + item.pricePoisa * item.quantity, 0);
  const wallet = await prisma.wallet.findUnique({ where: { userId: me.id } });
  return {
    totalEarnedPoisa,
    deliveredItems: items.length,
    cashBalancePoisa: wallet?.cashBalancePoisa ?? 0,
    heldCashPoisa: wallet?.heldCashPoisa ?? 0,
    items,
  };
}
export async function myBanners(me: AuthUser) {
  return { banners: await prisma.banner.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" } }) };
}
export async function updateMyBanner(me: AuthUser, id: string, input: Partial<z.infer<typeof bannerSchema>>) {
  const banner = await prisma.banner.findUnique({ where: { id } });
  if (!banner || banner.userId !== me.id) throw AppError.notFound("Banner not found");
  if (banner.status === "APPROVED") throw AppError.conflict("Approved banner edit করা যাবে না");
  return { banner: await prisma.banner.update({ where: { id }, data: { ...stripUndefined(input), status: "PENDING" } as Prisma.BannerUncheckedUpdateInput }) };
}
export async function deleteMyBanner(me: AuthUser, id: string) {
  const banner = await prisma.banner.findUnique({ where: { id } });
  if (!banner || banner.userId !== me.id) throw AppError.notFound("Banner not found");
  if (banner.status === "APPROVED") throw AppError.conflict("Approved banner delete করা যাবে না");
  await prisma.banner.delete({ where: { id } });
  return { deleted: true };
}
export async function listPendingShops() {
  return {
    shops: await prisma.shop.findMany({
      where: { deletedAt: null, status: "PENDING" },
      include: { owner: { select: sellerPublic } },
      orderBy: { createdAt: "desc" },
    }),
  };
}
export async function reviewShop(id: string, status: "APPROVED" | "REJECTED" | "SUSPENDED") {
  return { shop: await prisma.shop.update({ where: { id }, data: { status } }) };
}
export async function shopPostFeed() {
  return {
    posts: await prisma.shopPost.findMany({
      where: { shop: { status: "APPROVED", deletedAt: null } },
      include: { shop: { select: { id: true, name: true, logoUrl: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  };
}
export async function deleteShopProduct(me: AuthUser, shopId: string, productId: string) {
  await assertShopOwner(me, shopId);
  const result = await prisma.shopProduct.deleteMany({ where: { id: productId, shopId } });
  if (result.count === 0) throw AppError.notFound("Shop product not found");
  return { deleted: true };
}
export async function deleteShopPost(me: AuthUser, shopId: string, postId: string) {
  await assertShopOwner(me, shopId);
  const result = await prisma.shopPost.deleteMany({ where: { id: postId, shopId } });
  if (result.count === 0) throw AppError.notFound("Shop post not found");
  return { deleted: true };
}

export async function homeCategories() {
  return { categories: await prisma.category.findMany({ where: { isHome: true }, orderBy: { name: "asc" } }) };
}
export async function adminUpdateOrder(id: string, input: { status?: string; paymentStatus?: string }) {
  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) throw AppError.notFound("Order not found");
  return {
    order: await prisma.order.update({
      where: { id },
      data: stripUndefined(input) as never,
    }),
  };
}
