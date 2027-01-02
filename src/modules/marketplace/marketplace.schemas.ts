import { z } from "zod";
export const categorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  imageUrl: z.url().optional(),
  isHome: z.boolean().default(false),
  sortOrder: z.number().int().default(0),
});
export const sellerRequestSchema = z.object({
  businessName: z.string().trim().min(1).max(120),
  businessType: z.string().trim().max(80).optional(),
  businessAddress: z.string().trim().max(300).optional(),
  mobilePaymentProvider: z.string().trim().max(40).optional(),
  mobilePaymentNumber: z.string().trim().max(20).optional(),
  bankName: z.string().trim().max(80).optional(),
  bankAccountNumber: z.string().trim().max(40).optional(),
});
export const productSchema = z.object({
  categoryId: z.string().min(1).optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).optional(),
  pricePoisa: z.number().int().positive(),
  discountPricePoisa: z.number().int().positive().optional(),
  stock: z.number().int().min(0).default(0),
  images: z.array(z.url()).max(10).optional(),
  sizes: z.array(z.string().max(40)).max(20).optional(),
  colors: z.array(z.string().max(40)).max(20).optional(),
  coinUsagePercent: z.number().int().min(0).max(100).optional(),
});
export const cartAddSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(100).default(1),
  selectedSize: z.string().max(40).optional(),
  selectedColor: z.string().max(40).optional(),
});
export const addressSchema = z.object({
  label: z.string().trim().max(40).optional(),
  fullName: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(6).max(20),
  district: z.string().trim().min(1).max(80),
  fullAddress: z.string().trim().min(1).max(500),
  isDefault: z.boolean().default(false),
});
export const createOrderSchema = z.object({
  items: z.array(z.object({
    productId: z.string().min(1),
    quantity: z.number().int().min(1).max(100),
    selectedSize: z.string().max(40).optional(),
    selectedColor: z.string().max(40).optional(),
  })).min(1).max(50),
  addressId: z.string().min(1).optional(),
  shipping: z.object({
    name: z.string().trim().min(1).max(120),
    phone: z.string().trim().min(6).max(20),
    district: z.string().trim().min(1).max(80),
    address: z.string().trim().min(1).max(500),
  }).optional(),
  coinsUsed: z.number().int().min(0).default(0),
  useCashWallet: z.boolean().default(false),
}).refine((v) => Boolean(v.addressId || v.shipping), { message: "addressId or shipping required" });
export const orderStatusSchema = z.object({
  status: z.enum(["PROCESSING", "READY_TO_SHIP", "SHIPPED", "DELIVERED", "CANCELLED"]),
});
export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});
export const bannerSchema = z.object({
  title: z.string().trim().max(120).optional(),
  imageUrl: z.url(),
  linkUrl: z.url().optional(),
  placement: z.string().trim().max(40).default("HOME"),
  description: z.string().trim().max(500).optional(),
  ctaText: z.string().trim().max(60).optional(),
  ctaLink: z.url().optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
});
export const shopSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional(),
  logoUrl: z.url().optional(),
  coverUrl: z.url().optional(),
  district: z.string().trim().max(80).optional(),
  address: z.string().trim().max(300).optional(),
  phone: z.string().trim().max(20).optional(),
  mapLocation: z.string().trim().max(500).optional(),
  shopCategory: z.string().trim().max(80).optional(),
  shopOwnerName: z.string().trim().max(120).optional(),
});
export const shopProductSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  pricePoisa: z.number().int().positive().optional(),
  imageUrl: z.url().optional(),
});
export const shopPostSchema = z.object({
  title: z.string().trim().max(200).optional(),
  content: z.string().trim().min(1).max(5000),
  imageUrl: z.url().optional(),
});
