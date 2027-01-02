import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { AuthUser } from "../../shared/auth/auth-middleware";
import { isAdminRole } from "../../shared/auth/permissions";
import { stripUndefined } from "../../shared/utils/strip-undefined";
import { gradeQuiz, sanitizeQuestions, type QuizQuestion } from "./learning.logic";
import type { z } from "zod";
import type { chapterSchema, courseSchema, examSchema, lessonSchema, noteSchema, thesisSchema } from "./learning.schemas";

async function assertCommunityCourseManager(me: AuthUser, communityId: string): Promise<void> {
  if (isAdminRole(me.role)) return;
  const member = await prisma.communityMember.findUnique({
    where: { communityId_userId: { communityId, userId: me.id } },
  });
  if (!member || !["MAIN_ADMIN", "ADMIN", "EDITOR"].includes(member.role)) {
    throw AppError.forbidden("Community admin/editor ছাড়া course বানানো যাবে না");
  }
}

async function getCourseOrThrow(id: string) {
  const course = await prisma.course.findFirst({ where: { id, deletedAt: null } });
  if (!course) throw AppError.notFound("Course not found");
  return course;
}

async function assertCourseManager(me: AuthUser, courseId: string) {
  const course = await getCourseOrThrow(courseId);
  if (course.ownerId === me.id || isAdminRole(me.role)) return course;
  if (course.kind === "COMMUNITY" && course.communityId) {
    await assertCommunityCourseManager(me, course.communityId);
    return course;
  }
  throw AppError.forbidden("Not your course");
}

export async function listCourses(query: { kind?: string; communityId?: string; limit: number }) {
  return {
    courses: await prisma.course.findMany({
      where: {
        deletedAt: null,
        status: "PUBLISHED",
        ...(query.kind ? { kind: query.kind as never } : {}),
        ...(query.communityId ? { communityId: query.communityId } : {}),
      },
      include: { owner: { select: { id: true, name: true, username: true, avatarUrl: true } } },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(query.limit, 1), 100),
    }),
  };
}

export async function createCourse(me: AuthUser, input: z.infer<typeof courseSchema>) {
  if (input.kind === "COMMUNITY" && input.communityId) {
    await assertCommunityCourseManager(me, input.communityId);
  }
  return { course: await prisma.course.create({ data: stripUndefined({ ownerId: me.id, ...input }) as never }) };
}

export async function updateCourse(me: AuthUser, id: string, input: Partial<z.infer<typeof courseSchema>>) {
  await assertCourseManager(me, id);
  return { course: await prisma.course.update({ where: { id }, data: stripUndefined(input) as never }) };
}

export async function deleteCourse(me: AuthUser, id: string) {
  await assertCourseManager(me, id);
  await prisma.course.update({ where: { id }, data: { deletedAt: new Date() } });
  return { deleted: true };
}

export async function courseOutline(me: AuthUser, id: string) {
  const course = await getCourseOrThrow(id);
  const enrolled = await prisma.enrollment.findUnique({ where: { courseId_userId: { courseId: id, userId: me.id } } });
  const chapters = await prisma.chapter.findMany({
    where: { courseId: id },
    include: { lessons: { orderBy: { sortOrder: "asc" } } },
    orderBy: { sortOrder: "asc" },
  });
  const exams = await prisma.exam.findMany({ where: { courseId: id }, select: { id: true, title: true, type: true, passingScore: true } });
  return { course, enrolled: Boolean(enrolled), chapters, exams };
}

export async function addChapter(me: AuthUser, courseId: string, input: z.infer<typeof chapterSchema>) {
  await assertCourseManager(me, courseId);
  return { chapter: await prisma.chapter.create({ data: { courseId, ...input } }) };
}

export async function addLesson(me: AuthUser, chapterId: string, input: z.infer<typeof lessonSchema>) {
  const chapter = await prisma.chapter.findUnique({ where: { id: chapterId } });
  if (!chapter) throw AppError.notFound("Chapter not found");
  await assertCourseManager(me, chapter.courseId);
  return { lesson: await prisma.lesson.create({ data: stripUndefined({ chapterId, ...input }) as never }) };
}

export async function enroll(me: AuthUser, courseId: string) {
  const course = await getCourseOrThrow(courseId);
  if (course.status !== "PUBLISHED" && course.ownerId !== me.id) throw AppError.notFound("Course not found");
  const enrollment = await prisma.enrollment.upsert({
    where: { courseId_userId: { courseId, userId: me.id } },
    create: { courseId, userId: me.id },
    update: {},
  });
  return { enrollment };
}

async function assertEnrolled(me: AuthUser, courseId: string): Promise<void> {
  const enrollment = await prisma.enrollment.findUnique({
    where: { courseId_userId: { courseId, userId: me.id } },
  });
  if (!enrollment) throw AppError.forbidden("আগে course-এ enroll করো");
}

export async function completeLesson(me: AuthUser, courseId: string, lessonId: string) {
  await assertEnrolled(me, courseId);
  const lesson = await prisma.lesson.findFirst({ where: { id: lessonId, chapter: { courseId } } });
  if (!lesson) throw AppError.notFound("Lesson not found");
  const progress = await prisma.lessonProgress.upsert({
    where: { lessonId_userId: { lessonId, userId: me.id } },
    create: { lessonId, userId: me.id },
    update: {},
  });
  return { progress };
}

export async function myProgress(me: AuthUser, courseId: string) {
  await assertEnrolled(me, courseId);
  const totalLessons = await prisma.lesson.count({ where: { chapter: { courseId } } });
  const completed = await prisma.lessonProgress.count({
    where: { userId: me.id, lesson: { chapter: { courseId } } },
  });
  return { totalLessons, completedLessons: completed };
}

export async function addExam(me: AuthUser, courseId: string, input: z.infer<typeof examSchema>) {
  await assertCourseManager(me, courseId);
  return { exam: await prisma.exam.create({ data: stripUndefined({ courseId, ...input }) as never }) };
}

export async function getExam(me: AuthUser, examId: string) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) throw AppError.notFound("Exam not found");
  await assertEnrolled(me, exam.courseId);
  return {
    exam: {
      id: exam.id, courseId: exam.courseId, title: exam.title, type: exam.type,
      passingScore: exam.passingScore, timeLimitMinutes: exam.timeLimitMinutes,
      questions: sanitizeQuestions(exam.questions as unknown as QuizQuestion[]),
    },
  };
}

export async function attemptExam(
  me: AuthUser,
  examId: string,
  answers: { questionIndex: number; answer?: number; text?: string; audioUrl?: string; videoUrl?: string }[],
  meta?: { identityNumber?: string | undefined; startedAt?: string | undefined; proctoring?: unknown },
) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) throw AppError.notFound("Exam not found");
  await assertEnrolled(me, exam.courseId);
  const todayAttempts = await prisma.examAttempt.count({
    where: { examId, userId: me.id, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
  });
  if (todayAttempts >= 5) throw AppError.badRequest("আজ এই exam-এ সর্বোচ্চ ৫ বার attempt হয়ে গেছে");
  if (meta?.startedAt && exam.timeLimitMinutes) {
    const elapsedMinutes = (Date.now() - new Date(meta.startedAt).getTime()) / 60000;
    if (elapsedMinutes > exam.timeLimitMinutes + 5) {
      throw AppError.badRequest("Exam-এর সময় শেষ হয়ে গেছে");
    }
  }
  const proctoring = meta?.proctoring as { blocked?: boolean } | undefined;
  if (proctoring?.blocked) throw AppError.badRequest("Proctoring-এর কারণে exam submission বন্ধ");
  const metaData = stripUndefined({
    identityNumber: meta?.identityNumber,
    startedAt: meta?.startedAt ? new Date(meta.startedAt) : undefined,
    proctoring: meta?.proctoring,
  });
  if (exam.type === "QUIZ") {
    const score = gradeQuiz(exam.questions as unknown as QuizQuestion[], answers.map((a) => ({ questionIndex: a.questionIndex, answer: a.answer ?? -1 })));
    const attempt = await prisma.examAttempt.create({
      data: { examId, userId: me.id, answers, score, passed: score >= exam.passingScore, graded: true, ...metaData } as never,
    });
    return { attempt };
  }
  const attempt = await prisma.examAttempt.create({
    data: { examId, userId: me.id, answers, graded: false, ...metaData } as never,
  });
  return { attempt };
}

export async function courseAttempts(me: AuthUser, courseId: string) {
  await assertCourseManager(me, courseId);
  return {
    attempts: await prisma.examAttempt.findMany({
      where: { exam: { courseId } },
      include: {
        exam: { select: { id: true, title: true } },
        user: { select: { id: true, name: true, username: true, avatarUrl: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
  };
}

export async function gradeAttempt(me: AuthUser, attemptId: string, score: number, feedback?: string) {
  const attempt = await prisma.examAttempt.findUnique({ where: { id: attemptId }, include: { exam: true } });
  if (!attempt) throw AppError.notFound("Attempt not found");
  await assertCourseManager(me, attempt.exam.courseId);
  const clamped = Math.min(100, Math.max(0, score));
  return {
    attempt: await prisma.examAttempt.update({
      where: { id: attemptId },
      data: { score: clamped, passed: clamped >= attempt.exam.passingScore, graded: true, ...(feedback ? { feedback } : {}) },
    }),
  };
}

export async function issueCertificate(me: AuthUser, courseId: string) {
  await assertEnrolled(me, courseId);
  const totalLessons = await prisma.lesson.count({ where: { chapter: { courseId } } });
  const completed = await prisma.lessonProgress.count({
    where: { userId: me.id, lesson: { chapter: { courseId } } },
  });
  if (completed < totalLessons) throw AppError.conflict("সব lesson শেষ করো আগে");
  const exams = await prisma.exam.findMany({ where: { courseId }, select: { id: true } });
  for (const exam of exams) {
    const last = await prisma.examAttempt.findFirst({
      where: { examId: exam.id, userId: me.id },
      orderBy: { createdAt: "desc" },
    });
    if (!last || last.passed !== true) throw AppError.conflict("সব exam-এ pass করতে হবে");
  }
  const certificate = await prisma.certificate.upsert({
    where: { courseId_userId: { courseId, userId: me.id } },
    create: { courseId, userId: me.id },
    update: {},
  });
  return { certificate };
}

// ---------- Notes ----------
export async function listNotes(me: AuthUser) {
  return { notes: await prisma.note.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" } }) };
}
export async function addNote(me: AuthUser, input: z.infer<typeof noteSchema>) {
  return { note: await prisma.note.create({ data: { userId: me.id, content: input.content } }) };
}
export async function deleteNote(me: AuthUser, id: string) {
  const result = await prisma.note.deleteMany({ where: { id, userId: me.id } });
  if (result.count === 0) throw AppError.notFound("Note not found");
  return { deleted: true };
}

// ---------- Thesis ----------
export async function listThesis() {
  return { thesis: await prisma.thesis.findMany({ orderBy: { createdAt: "desc" }, take: 200 }) };
}
export async function addThesis(input: z.infer<typeof thesisSchema>) {
  return { thesis: await prisma.thesis.create({ data: stripUndefined(input) as never }) };
}
export async function deleteThesis(id: string) {
  await prisma.thesis.delete({ where: { id } });
  return { deleted: true };
}

export async function enrollUser(me: AuthUser, courseId: string, userId: string) {
  await assertCourseManager(me, courseId);
  const enrollment = await prisma.enrollment.upsert({
    where: { courseId_userId: { courseId, userId } },
    create: { courseId, userId },
    update: {},
  });
  return { enrollment };
}

export async function courseStudents(me: AuthUser, courseId: string) {
  await assertCourseManager(me, courseId);
  const enrollments = await prisma.enrollment.findMany({
    where: { courseId },
    include: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return { students: enrollments.map((e) => ({ ...e.user, enrolledAt: e.createdAt })) };
}

export async function studentDashboard(me: AuthUser, courseId: string, userId: string) {
  await assertCourseManager(me, courseId);
  const [totalLessons, completed, attempts, certificate] = await Promise.all([
    prisma.lesson.count({ where: { chapter: { courseId } } }),
    prisma.lessonProgress.count({ where: { userId, lesson: { chapter: { courseId } } } }),
    prisma.examAttempt.findMany({
      where: { userId, exam: { courseId } },
      include: { exam: { select: { id: true, title: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.certificate.findUnique({ where: { courseId_userId: { courseId, userId } } }),
  ]);
  return { totalLessons, completedLessons: completed, attempts, certificate };
}

export async function updateChapter(me: AuthUser, chapterId: string, input: Partial<z.infer<typeof chapterSchema>>) {
  const chapter = await prisma.chapter.findUnique({ where: { id: chapterId } });
  if (!chapter) throw AppError.notFound("Chapter not found");
  await assertCourseManager(me, chapter.courseId);
  return { chapter: await prisma.chapter.update({ where: { id: chapterId }, data: stripUndefined(input) }) };
}
export async function deleteChapter(me: AuthUser, chapterId: string) {
  const chapter = await prisma.chapter.findUnique({ where: { id: chapterId } });
  if (!chapter) throw AppError.notFound("Chapter not found");
  await assertCourseManager(me, chapter.courseId);
  await prisma.chapter.delete({ where: { id: chapterId } });
  return { deleted: true };
}
export async function updateLesson(me: AuthUser, lessonId: string, input: Partial<z.infer<typeof lessonSchema>>) {
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, include: { chapter: true } });
  if (!lesson) throw AppError.notFound("Lesson not found");
  await assertCourseManager(me, lesson.chapter.courseId);
  return { lesson: await prisma.lesson.update({ where: { id: lessonId }, data: stripUndefined(input) }) };
}
export async function deleteLesson(me: AuthUser, lessonId: string) {
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, include: { chapter: true } });
  if (!lesson) throw AppError.notFound("Lesson not found");
  await assertCourseManager(me, lesson.chapter.courseId);
  await prisma.lesson.delete({ where: { id: lessonId } });
  return { deleted: true };
}
export async function updateExam(me: AuthUser, examId: string, input: Partial<z.infer<typeof examSchema>>) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) throw AppError.notFound("Exam not found");
  await assertCourseManager(me, exam.courseId);
  return { exam: await prisma.exam.update({ where: { id: examId }, data: stripUndefined(input) as never }) };
}
export async function deleteExam(me: AuthUser, examId: string) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) throw AppError.notFound("Exam not found");
  await assertCourseManager(me, exam.courseId);
  await prisma.exam.delete({ where: { id: examId } });
  return { deleted: true };
}

export async function myCourses(me: AuthUser) {
  const [owned, enrolled] = await Promise.all([
    prisma.course.findMany({ where: { ownerId: me.id, deletedAt: null }, orderBy: { createdAt: "desc" } }),
    prisma.enrollment.findMany({
      where: { userId: me.id },
      include: { course: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  return { owned, enrolled: enrolled.map((e) => e.course) };
}

export async function myCertificates(me: AuthUser) {
  return {
    certificates: await prisma.certificate.findMany({
      where: { userId: me.id },
      include: { course: { select: { id: true, title: true } } },
      orderBy: { issuedAt: "desc" },
    }),
  };
}

export async function updateNote(me: AuthUser, id: string, content: string) {
  const result = await prisma.note.updateMany({ where: { id, userId: me.id }, data: { content } });
  if (result.count === 0) throw AppError.notFound("Note not found");
  return { note: await prisma.note.findUnique({ where: { id } }) };
}

export async function updateThesis(id: string, input: Partial<z.infer<typeof thesisSchema>>) {
  return { thesis: await prisma.thesis.update({ where: { id }, data: stripUndefined(input) }) };
}

export async function attemptDetail(me: AuthUser, attemptId: string) {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: { exam: { select: { id: true, title: true, courseId: true, passingScore: true } } },
  });
  if (!attempt) throw AppError.notFound("Attempt not found");
  if (attempt.userId !== me.id) await assertCourseManager(me, attempt.exam.courseId);
  return { attempt };
}

export async function resultSheet(me: AuthUser, courseId: string, userId?: string) {
  const targetId = userId ?? me.id;
  if (targetId !== me.id) await assertCourseManager(me, courseId);
  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true, title: true } });
  if (!course) throw AppError.notFound("Course not found");
  const [student, totalLessons, completed, attempts, certificate] = await Promise.all([
    prisma.user.findUnique({ where: { id: targetId }, select: { id: true, name: true, username: true } }),
    prisma.lesson.count({ where: { chapter: { courseId } } }),
    prisma.lessonProgress.count({ where: { userId: targetId, lesson: { chapter: { courseId } } } }),
    prisma.examAttempt.findMany({
      where: { userId: targetId, exam: { courseId } },
      include: { exam: { select: { id: true, title: true, passingScore: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.certificate.findUnique({ where: { courseId_userId: { courseId, userId: targetId } } }),
  ]);
  return {
    resultSheet: {
      course,
      student,
      lessons: { total: totalLessons, completed },
      exams: attempts.map((attempt) => ({
        exam: attempt.exam.title,
        score: attempt.score,
        passed: attempt.passed,
        graded: attempt.graded,
        date: attempt.createdAt,
      })),
      certificateIssued: Boolean(certificate),
    },
  };
}

export async function searchCourses(query: string) {
  return {
    courses: await prisma.course.findMany({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        OR: [
          { title: { contains: query, mode: "insensitive" } },
          { description: { contains: query, mode: "insensitive" } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  };
}
export async function verifyCertificate(certificateId: string) {
  const certificate = await prisma.certificate.findUnique({
    where: { id: certificateId },
    include: {
      course: { select: { id: true, title: true } },
      user: { select: { id: true, name: true, username: true } },
    },
  });
  if (!certificate) return { valid: false, certificate: null };
  return { valid: true, certificate };
}

export async function answerSheet(me: AuthUser, attemptId: string) {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: { exam: { include: { course: true } }, user: { select: { id: true, name: true, username: true } } },
  });
  if (!attempt) throw AppError.notFound("Attempt not found");
  const course = attempt.exam.course;
  const manager = course.ownerId === me.id || isAdminRole(me.role);
  if (attempt.userId !== me.id && !manager) throw AppError.notFound("Attempt not found");
  const questions = attempt.exam.questions as Array<Record<string, unknown>>;
  const answers = attempt.answers as Array<Record<string, unknown>>;
  return {
    answerSheet: {
      examTitle: attempt.exam.title,
      courseTitle: course.title,
      student: attempt.user,
      score: attempt.score,
      passed: attempt.passed,
      graded: attempt.graded,
      feedback: attempt.feedback,
      proctoring: attempt.proctoring,
      items: questions.map((question, index) => {
        const answer = answers.find((item) => item.questionIndex === index);
        return {
          questionIndex: index,
          question: question.question,
          options: question.options,
          correctIndex: manager || attempt.graded ? question.correctIndex : undefined,
          givenAnswer: answer?.answer,
          text: answer?.text,
          audioUrl: answer?.audioUrl,
          videoUrl: answer?.videoUrl,
        };
      }),
    },
  };
}

export async function addCourseVideo(me: AuthUser, courseId: string, video: { title?: string; url: string }) {
  const course = await prisma.course.findFirst({ where: { id: courseId, deletedAt: null } });
  if (!course) throw AppError.notFound("Course not found");
  if (course.ownerId !== me.id && !isAdminRole(me.role)) throw AppError.forbidden("Course owner only");
  const videos = Array.isArray(course.videos) ? [...(course.videos as unknown[])] : [];
  videos.push(video);
  return { course: await prisma.course.update({ where: { id: courseId }, data: { videos: videos as never } }) };
}
export async function removeCourseVideo(me: AuthUser, courseId: string, index: number) {
  const course = await prisma.course.findFirst({ where: { id: courseId, deletedAt: null } });
  if (!course) throw AppError.notFound("Course not found");
  if (course.ownerId !== me.id && !isAdminRole(me.role)) throw AppError.forbidden("Course owner only");
  const videos = Array.isArray(course.videos) ? [...(course.videos as unknown[])] : [];
  if (index < 0 || index >= videos.length) throw AppError.notFound("Video not found");
  videos.splice(index, 1);
  return { course: await prisma.course.update({ where: { id: courseId }, data: { videos: videos as never } }) };
}
