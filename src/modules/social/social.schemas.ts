import { z } from "zod";

export const paginationSchema = z.object({
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const peopleQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(80).optional(),
});

export const userIdBodySchema = z.object({ userId: z.string().uuid() });

const mediaItem = z.object({
  url: z.string().url(),
  type: z.enum(["image", "video", "pdf"]),
});

export const createPostSchema = z
  .object({
    content: z.string().trim().max(5000).optional(),
    media: z.array(mediaItem).max(10).optional(),
    category: z.string().trim().max(60).optional(),
    kind: z.enum(["OPINION", "ADMIN", "THESIS", "AI"]).default("OPINION"),
    privacy: z.enum(["PUBLIC", "FRIENDS", "ONLY_ME"]).default("PUBLIC"),
  })
  .refine((value) => Boolean(value.content) || (value.media?.length ?? 0) > 0, {
    message: "Content or media is required",
  });

export const updatePostSchema = z.object({
  content: z.string().trim().max(5000).optional(),
  privacy: z.enum(["PUBLIC", "FRIENDS", "ONLY_ME"]).optional(),
  category: z.string().trim().max(60).nullable().optional(),
});

export const reactionSchema = z.object({
  type: z.enum(["LIKE", "LOVE", "HAHA", "WOW", "SAD", "ANGRY"]).default("LIKE"),
});

export const commentSchema = z.object({
  content: z.string().trim().min(1).max(2000),
});

export const shareSchema = z.object({
  message: z.string().trim().max(2000).optional(),
});

export const reportSchema = z.object({
  targetType: z.enum(["USER", "POST", "COMMENT"]),
  targetId: z.string().uuid(),
  reason: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional(),
});
