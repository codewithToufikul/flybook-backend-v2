import { z } from "zod";
export const createCommunitySchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  category: z.string().trim().max(60).optional(),
  logoUrl: z.url().optional(),
  coverUrl: z.url().optional(),
  privacy: z.enum(["PUBLIC", "PRIVATE"]).default("PUBLIC"),
});
export const updateCommunitySchema = createCommunitySchema.partial().extend({
  isVerified: z.boolean().optional(),
});
export const roleBodySchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["ADMIN", "EDITOR", "MEMBER"]),
});
const communityPostBase = z.object({
  type: z.enum(["TEXT", "VIDEO"]).default("TEXT"),
  title: z.string().trim().max(300).optional(),
  content: z.string().trim().max(20000).optional(),
  media: z.array(z.url()).max(10).optional(),
  visibility: z.enum(["PUBLIC", "MEMBERS"]).default("PUBLIC"),
  accessCode: z.string().min(4).max(64).optional(),
  courseId: z.string().min(1).optional(),
});
export const createCommunityPostSchema = communityPostBase.refine(
  (v) => Boolean(v.title || v.content || v.media?.length),
  { message: "title, content or media required" },
);
export const updateCommunityPostSchema = communityPostBase.partial();
export const pinSchema = z.object({ pin: z.boolean() });
