import { Router } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, getAuthUser, requireRole } from "../../shared/auth/auth-middleware";
import { sendSuccess } from "../../shared/utils/response";
import { getRequiredParam } from "../../shared/utils/params";
import { attemptSchema, chapterSchema, courseBaseSchema, courseSchema, examSchema, lessonSchema, noteSchema, thesisSchema } from "./learning.schemas";
import * as svc from "./learning.service";

export function createLearningRouter(): Router {
  const router = Router();

  router.get("/thesis", async (_req, res, next) => {
    try { sendSuccess(res, await svc.listThesis()); } catch (e) { next(e); }
  });

  router.use(requireAuth);

  router.get("/courses", validate({ query: z.object({
    kind: z.enum(["COMMUNITY", "SIMPLE"]).optional(),
    communityId: z.string().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  }) }), async (req, res, next) => {
    try {
      sendSuccess(res, await svc.listCourses({
        limit: Number(req.query.limit ?? 50),
        ...(typeof req.query.kind === "string" ? { kind: req.query.kind } : {}),
        ...(typeof req.query.communityId === "string" ? { communityId: req.query.communityId } : {}),
      }));
    } catch (e) { next(e); }
  });
  router.post("/courses", validate({ body: courseSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createCourse(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.patch("/courses/:id", validate({ body: courseBaseSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateCourse(getAuthUser(req), getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/courses/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteCourse(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/courses/:id/outline", async (req, res, next) => {
    try { sendSuccess(res, await svc.courseOutline(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/courses/:id/chapters", validate({ body: chapterSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.addChapter(getAuthUser(req), getRequiredParam(req, "id"), req.body), 201); } catch (e) { next(e); }
  });
  router.post("/chapters/:id/lessons", validate({ body: lessonSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.addLesson(getAuthUser(req), getRequiredParam(req, "id"), req.body), 201); } catch (e) { next(e); }
  });
  router.post("/courses/:id/enroll", async (req, res, next) => {
    try { sendSuccess(res, await svc.enroll(getAuthUser(req), getRequiredParam(req, "id")), 201); } catch (e) { next(e); }
  });
  router.post("/courses/:id/lessons/:lessonId/complete", async (req, res, next) => {
    try { sendSuccess(res, await svc.completeLesson(getAuthUser(req), getRequiredParam(req, "id"), getRequiredParam(req, "lessonId"))); } catch (e) { next(e); }
  });
  router.get("/courses/:id/progress", async (req, res, next) => {
    try { sendSuccess(res, await svc.myProgress(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/courses/:id/exams", validate({ body: examSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.addExam(getAuthUser(req), getRequiredParam(req, "id"), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/exams/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.getExam(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/exams/:id/attempt", validate({ body: attemptSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.attemptExam(getAuthUser(req), getRequiredParam(req, "id"), req.body.answers, { identityNumber: req.body.identityNumber, startedAt: req.body.startedAt, proctoring: req.body.proctoring }), 201); } catch (e) { next(e); }
  });
  router.get("/courses/:id/attempts", async (req, res, next) => {
    try { sendSuccess(res, await svc.courseAttempts(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/exam-attempts/:id/grade", validate({ body: z.object({
    score: z.number().int().min(0).max(100),
    feedback: z.string().max(2000).optional(),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.gradeAttempt(getAuthUser(req), getRequiredParam(req, "id"), req.body.score, req.body.feedback)); } catch (e) { next(e); }
  });
  router.post("/courses/:id/certificate", async (req, res, next) => {
    try { sendSuccess(res, await svc.issueCertificate(getAuthUser(req), getRequiredParam(req, "id")), 201); } catch (e) { next(e); }
  });

  router.get("/notes", async (req, res, next) => {
    try { sendSuccess(res, await svc.listNotes(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.post("/notes", validate({ body: noteSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.addNote(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.delete("/notes/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteNote(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });

  const admin = requireRole("ADMIN", "SUPER_ADMIN");
  router.post("/admin/thesis", admin, validate({ body: thesisSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.addThesis(req.body), 201); } catch (e) { next(e); }
  });
  router.delete("/admin/thesis/:id", admin, async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteThesis(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });

  router.post("/courses/:id/enroll-user", validate({ body: z.object({ userId: z.string().min(1) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.enrollUser(getAuthUser(req), getRequiredParam(req, "id"), req.body.userId), 201); } catch (e) { next(e); }
  });
  router.get("/courses/:id/students", async (req, res, next) => {
    try { sendSuccess(res, await svc.courseStudents(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/courses/:id/students/:userId/dashboard", async (req, res, next) => {
    try { sendSuccess(res, await svc.studentDashboard(getAuthUser(req), getRequiredParam(req, "id"), getRequiredParam(req, "userId"))); } catch (e) { next(e); }
  });
  router.patch("/chapters/:id", validate({ body: chapterSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateChapter(getAuthUser(req), getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/chapters/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteChapter(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.patch("/lessons/:id", validate({ body: lessonSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateLesson(getAuthUser(req), getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/lessons/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteLesson(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.patch("/exams/:id", validate({ body: examSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateExam(getAuthUser(req), getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/exams/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteExam(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/my-courses", async (req, res, next) => {
    try { sendSuccess(res, await svc.myCourses(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/my-certificates", async (req, res, next) => {
    try { sendSuccess(res, await svc.myCertificates(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.patch("/notes/:id", validate({ body: noteSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateNote(getAuthUser(req), getRequiredParam(req, "id"), req.body.content)); } catch (e) { next(e); }
  });
  router.patch("/admin/thesis/:id", requireRole("ADMIN", "SUPER_ADMIN"), validate({ body: thesisSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateThesis(getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.get("/exam-attempts/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.attemptDetail(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/courses/:id/result-sheet", validate({ query: z.object({ userId: z.string().optional() }) }), async (req, res, next) => {
    try {
      sendSuccess(res, await svc.resultSheet(
        getAuthUser(req),
        getRequiredParam(req, "id"),
        typeof req.query.userId === "string" ? req.query.userId : undefined,
      ));
    } catch (e) { next(e); }
  });
  router.get("/courses/search", validate({ query: z.object({ q: z.string().min(1).max(100) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.searchCourses(String(req.query.q))); } catch (e) { next(e); }
  });
  router.get("/certificates/:id/verify", async (req, res, next) => {
    try { sendSuccess(res, await svc.verifyCertificate(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/exam-attempts/:id/answer-sheet", async (req, res, next) => {
    try { sendSuccess(res, await svc.answerSheet(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/courses/:id/videos", validate({ body: z.object({ title: z.string().max(200).optional(), url: z.url() }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.addCourseVideo(getAuthUser(req), getRequiredParam(req, "id"), req.body), 201); } catch (e) { next(e); }
  });
  router.delete("/courses/:id/videos/:index", async (req, res, next) => {
    try { sendSuccess(res, await svc.removeCourseVideo(getAuthUser(req), getRequiredParam(req, "id"), Number(getRequiredParam(req, "index")))); } catch (e) { next(e); }
  });
  return router;
}
