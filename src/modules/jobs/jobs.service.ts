import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { AuthUser } from "../../shared/auth/auth-middleware";
import { isAdminRole } from "../../shared/auth/permissions";
import { stripUndefined } from "../../shared/utils/strip-undefined";
import { escrowHold, escrowRefund, escrowRelease } from "../wallet/wallet.service";
import { notify } from "../notification/notification.service";
import type { z } from "zod";
import type { applySchema, employerSchema, jobBaseSchema, jobSchema, projectSchema, proposalSchema } from "./jobs.schemas";

const publicUser = { id: true, name: true, username: true, avatarUrl: true } as const;
const AUTO_RELEASE_DAYS = 7;

// ---------- Employer ----------
export async function applyEmployer(me: AuthUser, input: z.infer<typeof employerSchema>) {
  const existing = await prisma.employerProfile.findUnique({ where: { userId: me.id } });
  if (existing && existing.status !== "REJECTED") throw AppError.conflict("Employer profile already exists");
  const profile = existing
    ? await prisma.employerProfile.update({ where: { userId: me.id }, data: { ...stripUndefined(input), status: "PENDING", rejectReason: null } })
    : await prisma.employerProfile.create({ data: stripUndefined({ userId: me.id, ...input }) as never });
  return { employerProfile: profile };
}
export async function myEmployerStatus(me: AuthUser) {
  return { employerProfile: await prisma.employerProfile.findUnique({ where: { userId: me.id } }) };
}
export async function listEmployerRequests() {
  return {
    employerProfiles: await prisma.employerProfile.findMany({
      where: { status: "PENDING" },
      include: { user: { select: publicUser } },
      orderBy: { createdAt: "desc" },
    }),
  };
}
export async function reviewEmployer(id: string, status: "APPROVED" | "REJECTED", reason?: string) {
  return {
    employerProfile: await prisma.employerProfile.update({
      where: { id },
      data: { status, ...(reason ? { rejectReason: reason } : {}) },
    }),
  };
}
async function assertApprovedEmployer(me: AuthUser): Promise<void> {
  if (isAdminRole(me.role)) return;
  const profile = await prisma.employerProfile.findUnique({ where: { userId: me.id } });
  if (!profile || profile.status !== "APPROVED") throw AppError.forbidden("Approved employer account required");
}

// ---------- Jobs ----------
export async function createJob(me: AuthUser, input: z.infer<typeof jobSchema>) {
  await assertApprovedEmployer(me);
  return { job: await prisma.job.create({ data: stripUndefined({ employerId: me.id, ...input }) as never }) };
}
export async function listJobs(query: { search?: string; category?: string; jobType?: string; location?: string; experienceLevel?: string; limit: number }) {
  return {
    jobs: await prisma.job.findMany({
      where: {
        status: "OPEN",
        AND: [
          { OR: [{ deadline: null }, { deadline: { gt: new Date() } }] },
          ...(query.search ? [{ OR: [
            { title: { contains: query.search, mode: "insensitive" as const } },
            { description: { contains: query.search, mode: "insensitive" as const } },
          ] }] : []),
        ],
        ...(query.category ? { category: query.category } : {}),
        ...(query.jobType ? { jobType: query.jobType } : {}),
        ...(query.location ? { location: { contains: query.location, mode: "insensitive" } } : {}),
        ...(query.experienceLevel ? { experienceLevel: query.experienceLevel } : {}),
      },
      include: { employer: { select: publicUser }, _count: { select: { applications: true } } },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(query.limit, 1), 100),
    }),
  };
}
export async function getJob(id: string) {
  const job = await prisma.job.findUnique({ where: { id }, include: { employer: { select: publicUser } } });
  if (!job) throw AppError.notFound("Job not found");
  await prisma.job.update({ where: { id }, data: { views: { increment: 1 } } });
  return { job: { ...job, views: job.views + 1 } };
}
export async function updateJob(me: AuthUser, id: string, input: Partial<z.infer<typeof jobBaseSchema>>) {
  const job = await prisma.job.findUnique({ where: { id } });
  if (!job) throw AppError.notFound("Job not found");
  if (job.employerId !== me.id && !isAdminRole(me.role)) throw AppError.forbidden("Not your job");
  return { job: await prisma.job.update({ where: { id }, data: stripUndefined(input) as never }) };
}
export async function applyJob(me: AuthUser, jobId: string, input: z.infer<typeof applySchema>) {
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job) throw AppError.notFound("Job not found");
  if (job.status !== "OPEN") throw AppError.conflict("Job বন্ধ আছে");
  if (job.deadline && job.deadline < new Date()) throw AppError.conflict("Deadline পেরিয়ে গেছে");
  const existing = await prisma.jobApplication.findUnique({
    where: { jobId_applicantId: { jobId, applicantId: me.id } },
  });
  if (existing) throw AppError.conflict("আগেই apply করেছো");
  const application = await prisma.jobApplication.create({
    data: stripUndefined({ jobId, applicantId: me.id, ...input }) as never,
  });
  await notify({
    userId: job.employerId, actorId: me.id, type: "SYSTEM",
    title: "New application", body: `"${job.title}"-এ নতুন application`, data: { jobId },
  }).catch(() => undefined);
  return { application };
}
export async function myApplications(me: AuthUser) {
  return {
    applications: await prisma.jobApplication.findMany({
      where: { applicantId: me.id },
      include: { job: { select: { id: true, title: true, status: true } } },
      orderBy: { createdAt: "desc" },
    }),
  };
}
export async function jobApplications(me: AuthUser, jobId: string) {
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job) throw AppError.notFound("Job not found");
  if (job.employerId !== me.id && !isAdminRole(me.role)) throw AppError.forbidden("Not your job");
  return {
    applications: await prisma.jobApplication.findMany({
      where: { jobId },
      include: { applicant: { select: publicUser } },
      orderBy: { createdAt: "desc" },
    }),
  };
}
export async function updateApplicationStatus(me: AuthUser, applicationId: string, status: string) {
  const application = await prisma.jobApplication.findUnique({ where: { id: applicationId }, include: { job: true } });
  if (!application) throw AppError.notFound("Application not found");
  if (application.job.employerId !== me.id && !isAdminRole(me.role)) throw AppError.forbidden("Not your job");
  const updated = await prisma.jobApplication.update({ where: { id: applicationId }, data: { status: status as never } });
  await notify({
    userId: application.applicantId, actorId: me.id, type: "SYSTEM",
    title: "Application update", body: `"${application.job.title}" application: ${status.toLowerCase()}`,
  }).catch(() => undefined);
  return { application: updated };
}

// ---------- Freelance projects + escrow ----------
export async function createProject(me: AuthUser, input: z.infer<typeof projectSchema>) {
  return { project: await prisma.project.create({ data: stripUndefined({ clientId: me.id, ...input }) as never }) };
}
export async function listProjects(query: { search?: string; category?: string; budgetType?: string; minBudgetPoisa?: number; maxBudgetPoisa?: number; limit: number }) {
  return {
    projects: await prisma.project.findMany({
      where: {
        status: "OPEN",
        ...(query.category ? { category: query.category } : {}),
        ...(query.budgetType ? { budgetType: query.budgetType } : {}),
        ...(query.minBudgetPoisa !== undefined || query.maxBudgetPoisa !== undefined
          ? { budgetPoisa: {
              ...(query.minBudgetPoisa !== undefined ? { gte: query.minBudgetPoisa } : {}),
              ...(query.maxBudgetPoisa !== undefined ? { lte: query.maxBudgetPoisa } : {}),
            } }
          : {}),
        ...(query.search ? { title: { contains: query.search, mode: "insensitive" as const } } : {}),
      },
      include: { client: { select: publicUser } },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(query.limit, 1), 100),
    }),
  };
}
export async function getProject(id: string) {
  await autoReleaseExpired(id);
  const project = await prisma.project.findUnique({ where: { id }, include: { client: { select: publicUser } } });
  if (!project) throw AppError.notFound("Project not found");
  return { project };
}
export async function submitProposal(me: AuthUser, projectId: string, input: z.infer<typeof proposalSchema>) {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw AppError.notFound("Project not found");
  if (project.clientId === me.id) throw AppError.badRequest("নিজের project-এ proposal দেওয়া যাবে না");
  if (project.status !== "OPEN") throw AppError.conflict("Project আর open নেই");
  const existing = await prisma.proposal.findUnique({
    where: { projectId_freelancerId: { projectId, freelancerId: me.id } },
  });
  if (existing) throw AppError.conflict("আগেই proposal দিয়েছো");
  const proposal = await prisma.proposal.create({
    data: stripUndefined({ projectId, freelancerId: me.id, ...input }) as never,
  });
  await notify({
    userId: project.clientId, actorId: me.id, type: "SYSTEM",
    title: "New proposal", body: `"${project.title}"-এ নতুন proposal`, data: { projectId },
  }).catch(() => undefined);
  return { proposal };
}
export async function projectProposals(me: AuthUser, projectId: string) {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw AppError.notFound("Project not found");
  if (project.clientId !== me.id && !isAdminRole(me.role)) throw AppError.forbidden("Not your project");
  return {
    proposals: await prisma.proposal.findMany({
      where: { projectId },
      include: { freelancer: { select: publicUser } },
      orderBy: { createdAt: "desc" },
    }),
  };
}

/** Proposal accept = escrow hold। Client-এর cash wallet-এ টাকা না থাকলে accept হবে না। */
export async function acceptProposal(me: AuthUser, proposalId: string) {
  const result = await prisma.$transaction(async (tx) => {
    const proposal = await tx.proposal.findUnique({ where: { id: proposalId }, include: { project: true } });
    if (!proposal) throw AppError.notFound("Proposal not found");
    if (proposal.project.clientId !== me.id) throw AppError.forbidden("Not your project");
    if (proposal.project.status !== "OPEN") throw AppError.conflict("Project আর open নেই");
    if (proposal.status !== "PENDING") throw AppError.conflict("Proposal আর pending নেই");
    await escrowHold(tx, me.id, "CASH", proposal.proposedPricePoisa, proposal.projectId);
    await tx.proposal.update({ where: { id: proposalId }, data: { status: "ACCEPTED" } });
    await tx.proposal.updateMany({
      where: { projectId: proposal.projectId, status: "PENDING", id: { not: proposalId } },
      data: { status: "REJECTED" },
    });
    const project = await tx.project.update({
      where: { id: proposal.projectId },
      data: {
        status: "IN_PROGRESS",
        freelancerId: proposal.freelancerId,
        agreedPricePoisa: proposal.proposedPricePoisa,
      },
    });
    return { proposal, project };
  });
  await notify({
    userId: result.proposal.freelancerId, actorId: me.id, type: "SYSTEM",
    title: "Proposal accepted", body: `"${result.project.title}" কাজ শুরু করো, টাকা escrow-তে রাখা হয়েছে`,
    data: { projectId: result.project.id },
  }).catch(() => undefined);
  return { project: result.project };
}

export async function submitWork(me: AuthUser, projectId: string) {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw AppError.notFound("Project not found");
  if (project.freelancerId !== me.id) throw AppError.forbidden("তুমি এই project-এর freelancer নও");
  if (project.status !== "IN_PROGRESS") throw AppError.conflict("কাজ submit করার অবস্থায় নেই");
  const updated = await prisma.project.update({
    where: { id: projectId },
    data: { status: "SUBMITTED", submittedAt: new Date() },
  });
  await notify({
    userId: project.clientId, actorId: me.id, type: "SYSTEM",
    title: "Work submitted", body: `"${project.title}" কাজ জমা হয়েছে — 7 দিনের মধ্যে সিদ্ধান্ত নাও`,
    data: { projectId },
  }).catch(() => undefined);
  return { project: updated };
}

async function releaseProject(projectId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const project = await tx.project.findUnique({ where: { id: projectId } });
    if (!project || project.status !== "SUBMITTED" || !project.freelancerId || !project.agreedPricePoisa) return false;
    const claimed = await tx.project.updateMany({
      where: { id: projectId, status: "SUBMITTED" },
      data: { status: "COMPLETED", completedAt: new Date() },
    });
    if (claimed.count === 0) return false;
    await escrowRelease(tx, project.clientId, project.freelancerId, "CASH", project.agreedPricePoisa, projectId);
    return true;
  });
}

export async function approveWork(me: AuthUser, projectId: string) {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw AppError.notFound("Project not found");
  if (project.clientId !== me.id) throw AppError.forbidden("Not your project");
  if (project.status !== "SUBMITTED") throw AppError.conflict("Approve করার মতো submission নেই");
  await releaseProject(projectId);
  if (project.freelancerId) {
    await notify({
      userId: project.freelancerId, actorId: me.id, type: "SYSTEM",
      title: "Payment released", body: `"${project.title}"-এর টাকা wallet-এ যোগ হয়েছে`, data: { projectId },
    }).catch(() => undefined);
  }
  return { project: await prisma.project.findUnique({ where: { id: projectId } }) };
}

export async function disputeProject(me: AuthUser, projectId: string) {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw AppError.notFound("Project not found");
  if (project.clientId !== me.id && project.freelancerId !== me.id) throw AppError.forbidden("Not your project");
  if (project.status !== "SUBMITTED" && project.status !== "IN_PROGRESS") {
    throw AppError.conflict("Dispute করার অবস্থায় নেই");
  }
  return { project: await prisma.project.update({ where: { id: projectId }, data: { status: "DISPUTED" } }) };
}

/** Admin dispute সিদ্ধান্ত: freelancer-কে release অথবা client-কে refund। */
export async function resolveDispute(projectId: string, decision: "RELEASE" | "REFUND") {
  const project = await prisma.$transaction(async (tx) => {
    const existing = await tx.project.findUnique({ where: { id: projectId } });
    if (!existing) throw AppError.notFound("Project not found");
    if (existing.status !== "DISPUTED") throw AppError.conflict("Project dispute-এ নেই");
    if (!existing.freelancerId || !existing.agreedPricePoisa) throw AppError.conflict("Escrow তথ্য নেই");
    if (decision === "RELEASE") {
      await escrowRelease(tx, existing.clientId, existing.freelancerId, "CASH", existing.agreedPricePoisa, projectId);
      return tx.project.update({ where: { id: projectId }, data: { status: "COMPLETED", completedAt: new Date() } });
    }
    await escrowRefund(tx, existing.clientId, "CASH", existing.agreedPricePoisa, projectId);
    return tx.project.update({ where: { id: projectId }, data: { status: "CANCELLED" } });
  });
  return { project };
}

/** Submit-এর 7 দিন পেরিয়ে গেলে auto-release (তোমার সিদ্ধান্ত)। */
export async function autoReleaseExpired(projectId?: string): Promise<number> {
  const cutoff = new Date(Date.now() - AUTO_RELEASE_DAYS * 24 * 60 * 60 * 1000);
  const candidates = await prisma.project.findMany({
    where: {
      status: "SUBMITTED",
      submittedAt: { lt: cutoff },
      ...(projectId ? { id: projectId } : {}),
    },
    select: { id: true, freelancerId: true, title: true },
    take: 100,
  });
  let released = 0;
  for (const candidate of candidates) {
    if (await releaseProject(candidate.id)) {
      released += 1;
      if (candidate.freelancerId) {
        await notify({
          userId: candidate.freelancerId, type: "SYSTEM",
          title: "Payment auto-released",
          body: `"${candidate.title}"-এর টাকা 7 দিন পর auto-release হয়েছে`,
          data: { projectId: candidate.id },
        }).catch(() => undefined);
      }
    }
  }
  return released;
}

export async function myProjects(me: AuthUser) {
  return { projects: await prisma.project.findMany({ where: { clientId: me.id }, orderBy: { createdAt: "desc" } }) };
}
export async function myProposals(me: AuthUser) {
  return {
    proposals: await prisma.proposal.findMany({
      where: { freelancerId: me.id },
      include: { project: { select: { id: true, title: true, status: true } } },
      orderBy: { createdAt: "desc" },
    }),
  };
}

export async function rejectProposal(me: AuthUser, proposalId: string) {
  const proposal = await prisma.proposal.findUnique({ where: { id: proposalId }, include: { project: true } });
  if (!proposal) throw AppError.notFound("Proposal not found");
  if (proposal.project.clientId !== me.id) throw AppError.forbidden("Not your project");
  if (proposal.status !== "PENDING") throw AppError.conflict("Proposal আর pending নেই");
  const updated = await prisma.proposal.update({ where: { id: proposalId }, data: { status: "REJECTED" } });
  await notify({
    userId: proposal.freelancerId, actorId: me.id, type: "SYSTEM",
    title: "Proposal rejected", body: `"${proposal.project.title}"-এর proposal reject হয়েছে`,
  }).catch(() => undefined);
  return { proposal: updated };
}

export async function myJobs(me: AuthUser) {
  return {
    jobs: await prisma.job.findMany({
      where: { employerId: me.id },
      include: { _count: { select: { applications: true } } },
      orderBy: { createdAt: "desc" },
    }),
  };
}

export async function adminReferralHistory() {
  const referrers = await prisma.user.findMany({
    where: { referrals: { some: {} } },
    select: { id: true, name: true, username: true, _count: { select: { referrals: true } } },
    orderBy: { referrals: { _count: "desc" } },
    take: 100,
  });
  return { referrers };
}

export async function adminTransferHistory() {
  return {
    transfers: await prisma.ledgerEntry.findMany({
      where: { type: { in: ["TRANSFER_IN", "TRANSFER_OUT"] } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
  };
}
