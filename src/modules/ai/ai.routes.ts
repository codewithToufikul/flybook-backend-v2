import { Router } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { requireAuth } from "../../shared/auth/auth-middleware";
import { sendSuccess } from "../../shared/utils/response";
import { AppError } from "../../shared/errors/AppError";
import { env } from "../../config/env";
import { logger } from "../../config/logger";

export async function askGemini(message: string): Promise<string | null> {
  if (!env.GEMINI_API_KEY) return null;
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${env.GEMINI_API_KEY}`,
      { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: message }] }] }) },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    return data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") || null;
  } catch { return null; }
}

export function createAiRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  // Translate — free MyMemory API, কোনো key লাগে না
  router.post("/translate", validate({ body: z.object({
    text: z.string().min(1).max(2000),
    sourceLang: z.string().min(2).max(10).default("bn"),
    targetLang: z.string().min(2).max(10).default("en"),
  }) }), async (req, res, next) => {
    try {
      const { text, sourceLang, targetLang } = req.body;
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${sourceLang}|${targetLang}`;
      const response = await fetch(url);
      if (!response.ok) throw AppError.badRequest("Translate service এখন কাজ করছে না");
      const data = (await response.json()) as { responseData?: { translatedText?: string } };
      sendSuccess(res, {
        original: text,
        translated: data.responseData?.translatedText ?? "",
        sourceLang,
        targetLang,
      });
    } catch (error) { next(error); }
  });

  // AI assistant — Gemini key .env-এ দিলে চালু
  router.post("/ai/chat", validate({ body: z.object({
    message: z.string().min(1).max(4000),
  }) }), async (req, res, next) => {
    try {
      if (!env.GEMINI_API_KEY) {
        throw new AppError(503, "AI_NOT_CONFIGURED", "AI assistant এখনো configure করা হয়নি (.env-এ GEMINI_API_KEY দাও)");
      }
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${env.GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: req.body.message }] }],
          }),
        },
      );
      if (!response.ok) {
        logger.warn({ status: response.status }, "Gemini request failed");
        throw AppError.badRequest("AI service এখন কাজ করছে না");
      }
      const data = (await response.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const reply = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
      sendSuccess(res, { reply });
    } catch (error) { next(error); }
  });

  return router;
}
