import { z } from "zod";
export const startCallSchema = z.object({
  calleeId: z.string().uuid(),
  type: z.enum(["AUDIO", "VIDEO"]).default("AUDIO"),
  conversationId: z.string().min(1).optional(),
});
