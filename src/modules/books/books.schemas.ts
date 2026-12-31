import { z } from "zod";

export const bookSchema = z.object({
  type: z.enum(["LIBRARY", "ONINDO"]).default("LIBRARY"),
  title: z.string().min(1).max(200),
  writer: z.string().max(120).optional(),
  details: z.string().max(2000).optional(),
  imageUrl: z.string().url().max(500).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  returnDays: z.number().int().min(1).max(90).default(14),
});

export const pdfBookSchema = z.object({
  title: z.string().min(1).max(200),
  writer: z.string().max(120).optional(),
  category: z.string().max(80).optional(),
  description: z.string().max(2000).optional(),
  pdfUrl: z.string().url().max(500),
  coverUrl: z.string().url().max(500).optional(),
  pageCount: z.number().int().min(1).max(100000).optional(),
});
