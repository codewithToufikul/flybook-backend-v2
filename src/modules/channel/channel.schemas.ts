import { z } from "zod";
export const createChannelSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  avatarUrl: z.url().optional(),
});
export const updateChannelSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  avatarUrl: z.url().nullable().optional(),
  isOfficial: z.boolean().optional(),
  isPinned: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
});
export const channelMessageSchema = z.object({
  text: z.string().trim().max(10000).optional(),
  mediaUrl: z.url().optional(),
}).refine((v) => Boolean(v.text || v.mediaUrl), { message: "text or mediaUrl required" });
export const updateChannelMessageSchema = z.object({ text: z.string().trim().min(1).max(10000) });
