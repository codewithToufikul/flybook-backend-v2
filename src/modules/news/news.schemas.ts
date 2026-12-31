import { z } from "zod";
export const portalSchema = z.object({
  name: z.string().trim().min(1).max(120),
  logoUrl: z.url().optional(),
  websiteUrl: z.url().optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});
export const updatePortalSchema = portalSchema.partial();
export const reorderSchema = z.object({ orderedIds: z.array(z.string().min(1)).min(1).max(200) });
export const articleSchema = z.object({
  title: z.string().trim().min(3).max(300),
  category: z.string().trim().max(60).optional(),
  summary: z.string().trim().max(1000).optional(),
  content: z.string().trim().min(1).max(100000),
  imageUrl: z.url().optional(),
  authorName: z.string().trim().max(120).optional(),
  portalId: z.string().min(1).optional(),
  isFeatured: z.boolean().optional(),
  status: z.enum(["DRAFT", "PUBLISHED"]).default("DRAFT"),
});
export const updateArticleSchema = articleSchema.partial();
