import { Router } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, getAuthUser } from "../../shared/auth/auth-middleware";
import { requirePermission } from "../../shared/auth/permissions";
import { sendSuccess } from "../../shared/utils/response";
import { getRequiredParam } from "../../shared/utils/params";
import {
  addressSchema, bannerSchema, cartAddSchema, categorySchema, createOrderSchema,
  orderStatusSchema, productSchema, reviewSchema, sellerRequestSchema,
  shopPostSchema, shopProductSchema, shopSchema,
} from "./marketplace.schemas";
import * as svc from "./marketplace.service";

export function createMarketplaceRouter(): Router {
  const router = Router();
  const manage = requirePermission("marketplace.manage");

  // Public catalog
  router.get("/categories", async (_req, res, next) => {
    try { sendSuccess(res, await svc.listCategories()); } catch (e) { next(e); }
  });
  router.get("/products", validate({ query: z.object({
    search: z.string().max(100).optional(),
    categoryId: z.string().optional(),
    featured: z.coerce.boolean().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  }) }), async (req, res, next) => {
    try {
      sendSuccess(res, await svc.listProducts({
        limit: Number(req.query.limit ?? 50),
        ...(typeof req.query.search === "string" ? { search: req.query.search } : {}),
        ...(typeof req.query.categoryId === "string" ? { categoryId: req.query.categoryId } : {}),
        ...(String(req.query.featured) === "true" ? { featured: true } : {}),
      }));
    } catch (e) { next(e); }
  });
  router.get("/products/top-rated", async (_req, res, next) => {
    try { sendSuccess(res, await svc.topRatedProducts()); } catch (e) { next(e); }
  });
  router.get("/products/high-discounts", async (_req, res, next) => {
    try { sendSuccess(res, await svc.highDiscountProducts()); } catch (e) { next(e); }
  });
  router.get("/categories/popular", async (_req, res, next) => {
    try { sendSuccess(res, await svc.mostPopularCategories()); } catch (e) { next(e); }
  });
  router.get("/products/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.getProduct(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/banners", validate({ query: z.object({ placement: z.string().max(40).default("HOME") }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.listBanners(String(req.query.placement ?? "HOME"))); } catch (e) { next(e); }
  });
  router.get("/shops", validate({ query: z.object({ district: z.string().max(80).optional() }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.listShops(typeof req.query.district === "string" ? req.query.district : undefined)); } catch (e) { next(e); }
  });
  router.get("/shops/posts/feed", async (_req, res, next) => {
    try { sendSuccess(res, await svc.shopPostFeed()); } catch (e) { next(e); }
  });
  router.get("/shops/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.getShop(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });

  router.use(requireAuth);

  // Category admin
  router.post("/admin/categories", manage, validate({ body: categorySchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createCategory(req.body), 201); } catch (e) { next(e); }
  });
  router.patch("/admin/categories/:id", manage, validate({ body: categorySchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateCategory(getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/admin/categories/:id", manage, async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteCategory(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });

  // Seller
  router.post("/seller/request", validate({ body: sellerRequestSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.requestSeller(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/seller/me", async (req, res, next) => {
    try { sendSuccess(res, await svc.mySellerProfile(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.patch("/seller/profile", validate({ body: sellerRequestSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateSellerProfile(getAuthUser(req), req.body)); } catch (e) { next(e); }
  });
  router.get("/admin/sellers", manage, validate({ query: z.object({ status: z.enum(["PENDING", "APPROVED", "REJECTED", "SUSPENDED"]).optional() }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.listSellerRequests(typeof req.query.status === "string" ? req.query.status : undefined)); } catch (e) { next(e); }
  });
  router.patch("/admin/sellers/:id", manage, validate({ body: z.object({ status: z.enum(["APPROVED", "REJECTED", "SUSPENDED"]) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.reviewSeller(getAuthUser(req), getRequiredParam(req, "id"), req.body.status)); } catch (e) { next(e); }
  });

  // Product write
  router.post("/products", validate({ body: productSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createProduct(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/seller/products", async (req, res, next) => {
    try { sendSuccess(res, await svc.myProducts(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.patch("/products/:id", validate({ body: productSchema.partial().extend({
    status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
    isFeatured: z.boolean().optional(),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateProduct(getAuthUser(req), getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/products/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteProduct(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/products/:id/reviews", validate({ body: reviewSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.reviewProduct(getAuthUser(req), getRequiredParam(req, "id"), req.body), 201); } catch (e) { next(e); }
  });

  // Cart
  router.get("/cart", async (req, res, next) => {
    try { sendSuccess(res, await svc.getCart(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.post("/cart/items", validate({ body: cartAddSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.addToCart(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.patch("/cart/items/:id", validate({ body: z.object({ quantity: z.number().int().min(0).max(100) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateCartItem(getAuthUser(req), getRequiredParam(req, "id"), req.body.quantity)); } catch (e) { next(e); }
  });
  router.delete("/cart/items/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.removeCartItem(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });

  // Address
  router.get("/addresses", async (req, res, next) => {
    try { sendSuccess(res, await svc.listAddresses(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.post("/addresses", validate({ body: addressSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createAddress(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.patch("/addresses/:id", validate({ body: addressSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateAddress(getAuthUser(req), getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/addresses/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteAddress(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });

  // Order
  router.post("/orders", validate({ body: createOrderSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createOrder(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/orders", async (req, res, next) => {
    try { sendSuccess(res, await svc.myOrders(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/orders/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.getOrder(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/orders/:id/cancel", async (req, res, next) => {
    try { sendSuccess(res, await svc.cancelOrder(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/seller/orders", async (req, res, next) => {
    try { sendSuccess(res, await svc.sellerOrders(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.patch("/seller/order-items/:id", validate({ body: orderStatusSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateOrderItemStatus(getAuthUser(req), getRequiredParam(req, "id"), req.body.status)); } catch (e) { next(e); }
  });
  router.get("/admin/orders", manage, validate({ query: z.object({ status: z.enum(["PENDING", "PROCESSING", "READY_TO_SHIP", "SHIPPED", "DELIVERED", "CANCELLED"]).optional() }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.adminOrders(typeof req.query.status === "string" ? req.query.status : undefined)); } catch (e) { next(e); }
  });

  // Banner
  router.post("/banners/request", validate({ body: bannerSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.requestBanner(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.post("/admin/banners", manage, validate({ body: bannerSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createAdminBanner(req.body), 201); } catch (e) { next(e); }
  });
  router.get("/admin/banners", manage, async (_req, res, next) => {
    try { sendSuccess(res, await svc.listBannerRequests()); } catch (e) { next(e); }
  });
  router.patch("/admin/banners/:id", manage, validate({ body: z.object({ status: z.enum(["APPROVED", "REJECTED"]) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.reviewBanner(getRequiredParam(req, "id"), req.body.status)); } catch (e) { next(e); }
  });

  // Shop write
  router.post("/shops", validate({ body: shopSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createShop(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.patch("/shops/:id", validate({ body: shopSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateShop(getAuthUser(req), getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/shops/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteShop(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/shops/:id/products", validate({ body: shopProductSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.addShopProduct(getAuthUser(req), getRequiredParam(req, "id"), req.body), 201); } catch (e) { next(e); }
  });
  router.post("/shops/:id/posts", validate({ body: shopPostSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.addShopPost(getAuthUser(req), getRequiredParam(req, "id"), req.body), 201); } catch (e) { next(e); }
  });

  router.get("/categories/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.getCategory(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/admin/products", manage, async (_req, res, next) => {
    try { sendSuccess(res, await svc.adminProducts()); } catch (e) { next(e); }
  });
  router.get("/products/:id/reviews", async (req, res, next) => {
    try { sendSuccess(res, await svc.listProductReviews(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/sellers/check/:userId", async (req, res, next) => {
    try { sendSuccess(res, await svc.sellerCheck(getRequiredParam(req, "userId"))); } catch (e) { next(e); }
  });
  router.get("/seller/earnings", async (req, res, next) => {
    try { sendSuccess(res, await svc.sellerEarnings(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/banners/mine", async (req, res, next) => {
    try { sendSuccess(res, await svc.myBanners(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.patch("/banners/:id", validate({ body: bannerSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateMyBanner(getAuthUser(req), getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/banners/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteMyBanner(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/admin/shops/pending", manage, async (_req, res, next) => {
    try { sendSuccess(res, await svc.listPendingShops()); } catch (e) { next(e); }
  });
  router.patch("/admin/shops/:id", manage, validate({ body: z.object({ status: z.enum(["APPROVED", "REJECTED", "SUSPENDED"]) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.reviewShop(getRequiredParam(req, "id"), req.body.status)); } catch (e) { next(e); }
  });
  router.delete("/shops/:id/products/:productId", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteShopProduct(getAuthUser(req), getRequiredParam(req, "id"), getRequiredParam(req, "productId"))); } catch (e) { next(e); }
  });
  router.delete("/shops/:id/posts/:postId", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteShopPost(getAuthUser(req), getRequiredParam(req, "id"), getRequiredParam(req, "postId"))); } catch (e) { next(e); }
  });
  router.get("/home-categories", async (_req, res, next) => {
    try { sendSuccess(res, await svc.homeCategories()); } catch (e) { next(e); }
  });
  router.patch("/admin/orders/:id", manage, validate({ body: z.object({
    status: z.enum(["PENDING", "PROCESSING", "READY_TO_SHIP", "SHIPPED", "DELIVERED", "CANCELLED"]).optional(),
    paymentStatus: z.enum(["PENDING", "ADVANCE_PAID", "PAID", "REFUNDED"]).optional(),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.adminUpdateOrder(getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  return router;
}
