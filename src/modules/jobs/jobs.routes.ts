import { Router } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, getAuthUser } from "../../shared/auth/auth-middleware";
import { requirePermission } from "../../shared/auth/permissions";
import { sendSuccess } from "../../shared/utils/response";
import { getRequiredParam } from "../../shared/utils/params";
import { applySchema, employerSchema, jobBaseSchema, jobSchema, projectSchema, proposalSchema } from "./jobs.schemas";
import * as svc from "./jobs.service";

export function createJobsRouter(): Router {
  const router = Router();
  const manage = requirePermission("jobs.manage");

  router.get("/jobs", validate({ query: z.object({
    search: z.string().max(100).optional(),
    category: z.string().max(80).optional(),
    jobType: z.string().max(40).optional(),
    location: z.string().max(80).optional(),
    experienceLevel: z.string().max(40).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  }) }), async (req, res, next) => {
    try {
      sendSuccess(res, await svc.listJobs({
        limit: Number(req.query.limit ?? 50),
        ...(typeof req.query.search === "string" ? { search: req.query.search } : {}),
        ...(typeof req.query.category === "string" ? { category: req.query.category } : {}),
        ...(typeof req.query.jobType === "string" ? { jobType: req.query.jobType } : {}),
        ...(typeof req.query.location === "string" ? { location: req.query.location } : {}),
        ...(typeof req.query.experienceLevel === "string" ? { experienceLevel: req.query.experienceLevel } : {}),
      }));
    } catch (e) { next(e); }
  });
  router.get("/jobs/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.getJob(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/projects", validate({ query: z.object({
    search: z.string().max(100).optional(),
    category: z.string().max(80).optional(),
    budgetType: z.enum(["FIXED", "HOURLY"]).optional(),
    minBudgetPoisa: z.coerce.number().int().min(0).optional(),
    maxBudgetPoisa: z.coerce.number().int().min(0).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  }) }), async (req, res, next) => {
    try {
      sendSuccess(res, await svc.listProjects({
        limit: Number(req.query.limit ?? 50),
        ...(typeof req.query.search === "string" ? { search: req.query.search } : {}),
        ...(typeof req.query.category === "string" ? { category: req.query.category } : {}),
        ...(typeof req.query.budgetType === "string" ? { budgetType: req.query.budgetType } : {}),
        ...(req.query.minBudgetPoisa !== undefined ? { minBudgetPoisa: Number(req.query.minBudgetPoisa) } : {}),
        ...(req.query.maxBudgetPoisa !== undefined ? { maxBudgetPoisa: Number(req.query.maxBudgetPoisa) } : {}),
        ...(typeof req.query.location === "string" ? { location: req.query.location } : {}),
        ...(typeof req.query.experienceLevel === "string" ? { experienceLevel: req.query.experienceLevel } : {}),
      }));
    } catch (e) { next(e); }
  });
  router.get("/projects/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.getProject(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });

  router.use(requireAuth);

  router.post("/employers/apply", validate({ body: employerSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.applyEmployer(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/employers/status", async (req, res, next) => {
    try { sendSuccess(res, await svc.myEmployerStatus(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/admin/employers", manage, async (_req, res, next) => {
    try { sendSuccess(res, await svc.listEmployerRequests()); } catch (e) { next(e); }
  });
  router.patch("/admin/employers/:id", manage, validate({ body: z.object({
    status: z.enum(["APPROVED", "REJECTED"]),
    reason: z.string().max(500).optional(),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.reviewEmployer(getRequiredParam(req, "id"), req.body.status, req.body.reason)); } catch (e) { next(e); }
  });

  router.post("/jobs", validate({ body: jobSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createJob(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.patch("/jobs/:id", validate({ body: jobBaseSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateJob(getAuthUser(req), getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.post("/jobs/:id/apply", validate({ body: applySchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.applyJob(getAuthUser(req), getRequiredParam(req, "id"), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/my-applications", async (req, res, next) => {
    try { sendSuccess(res, await svc.myApplications(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/jobs/:id/applications", async (req, res, next) => {
    try { sendSuccess(res, await svc.jobApplications(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.patch("/job-applications/:id", validate({ body: z.object({
    status: z.enum(["SHORTLISTED", "REJECTED", "HIRED"]),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateApplicationStatus(getAuthUser(req), getRequiredParam(req, "id"), req.body.status)); } catch (e) { next(e); }
  });

  router.post("/projects", validate({ body: projectSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createProject(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/my-projects", async (req, res, next) => {
    try { sendSuccess(res, await svc.myProjects(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/my-proposals", async (req, res, next) => {
    try { sendSuccess(res, await svc.myProposals(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.post("/projects/:id/proposals", validate({ body: proposalSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.submitProposal(getAuthUser(req), getRequiredParam(req, "id"), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/projects/:id/proposals", async (req, res, next) => {
    try { sendSuccess(res, await svc.projectProposals(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/proposals/:id/accept", async (req, res, next) => {
    try { sendSuccess(res, await svc.acceptProposal(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/projects/:id/submit", async (req, res, next) => {
    try { sendSuccess(res, await svc.submitWork(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/projects/:id/approve", async (req, res, next) => {
    try { sendSuccess(res, await svc.approveWork(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/projects/:id/dispute", async (req, res, next) => {
    try { sendSuccess(res, await svc.disputeProject(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/admin/projects/:id/resolve-dispute", manage, validate({ body: z.object({
    decision: z.enum(["RELEASE", "REFUND"]),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.resolveDispute(getRequiredParam(req, "id"), req.body.decision)); } catch (e) { next(e); }
  });
  router.post("/admin/projects/auto-release", manage, async (_req, res, next) => {
    try { sendSuccess(res, { released: await svc.autoReleaseExpired() }); } catch (e) { next(e); }
  });

  router.post("/proposals/:id/reject", async (req, res, next) => {
    try { sendSuccess(res, await svc.rejectProposal(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/employer/jobs", async (req, res, next) => {
    try { sendSuccess(res, await svc.myJobs(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/admin/referrals/history", manage, async (_req, res, next) => {
    try { sendSuccess(res, await svc.adminReferralHistory()); } catch (e) { next(e); }
  });
  router.get("/admin/transfers", manage, async (_req, res, next) => {
    try { sendSuccess(res, await svc.adminTransferHistory()); } catch (e) { next(e); }
  });
  return router;
}
