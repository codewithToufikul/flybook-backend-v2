import { z } from "zod";

export const courseBaseSchema = z.object({
  kind: z.enum(["COMMUNITY", "SIMPLE"]),
  communityId: z.string().min(1).optional(),
  title: z.string().min(1).max(200),
  description: z.string().max(5000).optional(),
  coverUrl: z.string().url().max(500).optional(),
  status: z.enum(["DRAFT", "PUBLISHED"]).default("DRAFT"),
});

export const courseSchema = courseBaseSchema.refine((v) => v.kind !== "COMMUNITY" || Boolean(v.communityId), {
  message: "Community course-এর জন্য communityId লাগবে",
});

export const chapterSchema = z.object({
  title: z.string().min(1).max(200),
  sortOrder: z.number().int().min(0).default(0),
});

export const lessonSchema = z.object({
  title: z.string().min(1).max(200),
  content: z.string().max(50000).optional(),
  videoUrl: z.string().url().max(500).optional(),
  sortOrder: z.number().int().min(0).default(0),
});

export const examSchema = z.object({
  title: z.string().min(1).max(200),
  type: z.enum(["QUIZ", "WRITTEN", "LISTENING", "SPEAKING"]).default("QUIZ"),
  questions: z.array(z.object({
    question: z.string().min(1).max(2000),
    options: z.array(z.string().max(500)).min(2).max(8),
    correctIndex: z.number().int().min(0).max(7),
    marks: z.number().int().min(1).max(100).optional(),
  })).min(1).max(200),
  passingScore: z.number().int().min(0).max(100).default(40),
  timeLimitMinutes: z.number().int().min(1).max(600).optional(),
});

export const attemptSchema = z.object({
  identityNumber: z.string().max(60).optional(),
  startedAt: z.string().datetime().optional(),
  proctoring: z.object({ tabSwitches: z.number().int().min(0).max(1000).optional(), faceWarnings: z.number().int().min(0).max(1000).optional(), blocked: z.boolean().optional() }).optional(),
  answers: z.array(z.object({
    questionIndex: z.number().int().min(0),
    answer: z.number().int().min(0).optional(),
    text: z.string().max(20000).optional(),
    audioUrl: z.string().url().max(500).optional(),
    videoUrl: z.string().url().max(500).optional(),
  })).max(200),
});

export const noteSchema = z.object({ content: z.string().min(1).max(10000) });
export const thesisSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().max(5000).optional(),
  fileUrl: z.string().url().max(500).optional(),
});
