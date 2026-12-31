import { z } from "zod";
export const directConversationSchema = z.object({ userId: z.string().uuid() });
export const groupConversationSchema = z.object({
  title: z.string().trim().min(1).max(120),
  memberIds: z.array(z.string().uuid()).min(1).max(100),
});
export const sendMessageSchema = z.object({
  type: z.enum(["TEXT", "IMAGE", "FILE", "AUDIO", "VIDEO"]).default("TEXT"),
  text: z.string().trim().max(10000).optional(),
  mediaUrl: z.url().optional(),
  replyToId: z.string().min(1).optional(),
  mentionedPostId: z.string().min(1).optional(),
}).refine((v) => Boolean(v.text || v.mediaUrl), { message: "text or mediaUrl required" });
export const editMessageSchema = z.object({ text: z.string().trim().min(1).max(10000) });
export const messageListSchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
