import { stripUndefined } from "../../shared/utils/strip-undefined";
import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { AuthUser } from "../../shared/auth/auth-middleware";
import type { z } from "zod";
import type { accessUserSchema } from "./admin.schemas";

const publicAdminFields = { id: true, name: true, username: true, email: true, role: true, adminPermissions: true, status: true } as const;

export async function listAccessUsers() {
  return {
    users: await prisma.user.findMany({
      where: { OR: [{ role: { in: ["ADMIN", "SUPER_ADMIN"] } }, { adminPermissions: { isEmpty: false } }] },
      select: publicAdminFields,
      orderBy: { createdAt: "asc" },
    }),
  };
}

export async function searchUsers(q: string) {
  return {
    users: await prisma.user.findMany({
      where: {
        status: "ACTIVE",
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { username: { contains: q, mode: "insensitive" } },
        ],
      },
      select: publicAdminFields,
      take: 20,
    }),
  };
}

export async function setAccessUser(me: AuthUser, input: z.infer<typeof accessUserSchema>) {
  if (input.userId === me.id) throw AppError.badRequest("You cannot change your own access");
  const target = await prisma.user.findUnique({ where: { id: input.userId } });
  if (!target) throw AppError.notFound("User not found");
  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: input.userId },
      data: {
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.adminPermissions !== undefined ? { adminPermissions: [...new Set(input.adminPermissions)] } : {}),
      },
      select: publicAdminFields,
    });
    await tx.auditLog.create({
      data: { actorId: me.id, action: "admin.access.update", entityType: "user", entityId: input.userId, metadata: { role: user.role, adminPermissions: user.adminPermissions } },
    });
    return user;
  });
  return { user: updated };
}

export async function removeAccessUser(me: AuthUser, userId: string) {
  if (userId === me.id) throw AppError.badRequest("You cannot remove your own access");
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) throw AppError.notFound("User not found");
  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: userId },
      data: { role: "USER", adminPermissions: [] },
      select: publicAdminFields,
    });
    await tx.auditLog.create({
      data: { actorId: me.id, action: "admin.access.remove", entityType: "user", entityId: userId },
    });
    return user;
  });
  return { user: updated };
}

export async function listReports(status?: string) {
  return {
    reports: await prisma.report.findMany({
      where: status ? { status: status as never } : {},
      include: { reporter: { select: { id: true, name: true, username: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  };
}

export async function reviewReport(me: AuthUser, id: string, status: "REVIEWED" | "ACTIONED" | "DISMISSED") {
  const report = await prisma.report.findUnique({ where: { id } });
  if (!report) throw AppError.notFound("Report not found");
  const updated = await prisma.$transaction(async (tx) => {
    const r = await tx.report.update({ where: { id }, data: { status } });
    await tx.auditLog.create({
      data: { actorId: me.id, action: "report.review", entityType: "report", entityId: id, metadata: { status } },
    });
    return r;
  });
  return { report: updated };
}

export async function createAdminUser(
  me: AuthUser,
  input: { name: string; email: string; password: string; role: "ADMIN" | "SUPER_ADMIN"; adminPermissions?: string[] },
) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw AppError.conflict("এই email-এ account আছে");
  const bcrypt = (await import("bcryptjs")).default;
  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash: await bcrypt.hash(input.password, 12),
      role: input.role,
      adminPermissions: input.adminPermissions ?? [],
      emailVerifiedAt: new Date(),
    },
  });
  await prisma.auditLog.create({
    data: { actorId: me.id, action: "admin.create_admin_user", entityType: "user", entityId: user.id },
  });
  return { user: { id: user.id, name: user.name, email: user.email, role: user.role } };
}

export async function suspendUser(me: AuthUser, userId: string, suspend: boolean) {
  if (userId === me.id) throw AppError.badRequest("নিজেকে suspend করা যাবে না");
  const user = await prisma.user.update({
    where: { id: userId },
    data: { status: suspend ? "SUSPENDED" : "ACTIVE" },
  });
  if (suspend) {
    await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  await prisma.auditLog.create({
    data: { actorId: me.id, action: suspend ? "admin.suspend_user" : "admin.unsuspend_user", entityType: "user", entityId: userId },
  });
  return { user: { id: user.id, status: user.status } };
}

export async function setUserVerified(me: AuthUser, userId: string, isVerified: boolean) {
  const user = await prisma.user.update({ where: { id: userId }, data: { isVerified } });
  await prisma.auditLog.create({
    data: { actorId: me.id, action: isVerified ? "admin.verify_user" : "admin.unverify_user", entityType: "user", entityId: userId },
  });
  return { user: { id: user.id, isVerified: user.isVerified } };
}

export async function listHomeCategories() {
  return { categories: await prisma.homeCategory.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }) };
}
export async function createHomeCategory(input: { name: string; iconUrl?: string; sortOrder?: number }) {
  return { category: await prisma.homeCategory.create({ data: stripUndefined(input) as never }) };
}
export async function updateHomeCategory(id: string, input: Record<string, unknown>) {
  return { category: await prisma.homeCategory.update({ where: { id }, data: stripUndefined(input) as never }) };
}
export async function deleteHomeCategory(id: string) {
  await prisma.homeCategory.delete({ where: { id } });
  return { deleted: true };
}

export async function listLocations() {
  return { locations: await prisma.location.findMany({ orderBy: { name: "asc" }, take: 1000 }) };
}
export async function locationHierarchy() {
  const all = await prisma.location.findMany({ orderBy: { name: "asc" }, take: 1000 });
  const byId = new Map(all.map((item) => [item.id, { ...item, children: [] as unknown[] }]));
  const roots: unknown[] = [];
  for (const item of byId.values()) {
    if (item.parentId && byId.has(item.parentId)) byId.get(item.parentId)!.children.push(item);
    else roots.push(item);
  }
  return { locations: roots };
}
export async function getLocation(id: string) {
  const location = await prisma.location.findUnique({ where: { id }, include: { children: true, parent: true } });
  if (!location) throw AppError.notFound("Location not found");
  return { location };
}
export async function createLocation(input: { name: string; type?: string; parentId?: string }) {
  return { location: await prisma.location.create({ data: stripUndefined(input) as never }) };
}
export async function updateLocation(id: string, input: Record<string, unknown>) {
  return { location: await prisma.location.update({ where: { id }, data: stripUndefined(input) as never }) };
}
export async function deleteLocation(id: string) {
  await prisma.location.delete({ where: { id } });
  return { deleted: true };
}
export async function adminCommunityDetail(id: string) {
  const community = await prisma.community.findUnique({
    where: { id },
    include: {
      _count: { select: { members: true, posts: true } },
      posts: { take: 20, orderBy: { createdAt: "desc" } },
    },
  });
  if (!community) throw AppError.notFound("Community not found");
  return { community };
}
export async function adminCommunityStats() {
  const [total, publicCount, privateCount, members, posts] = await Promise.all([
    prisma.community.count({ where: { deletedAt: null } }),
    prisma.community.count({ where: { deletedAt: null, privacy: "PUBLIC" } }),
    prisma.community.count({ where: { deletedAt: null, privacy: "PRIVATE" } }),
    prisma.communityMember.count(),
    prisma.communityPost.count({ where: { deletedAt: null } }),
  ]);
  return { stats: { total, public: publicCount, private: privateCount, members, posts } };
}
export async function organizationsByUser(userId: string) {
  return { organizations: await prisma.organization.findMany({
    where: { ownerId: userId, status: "APPROVED" }, orderBy: { createdAt: "desc" },
  }) };
}
export async function sellerPublicProfile(id: string) {
  const seller = await prisma.sellerProfile.findFirst({
    where: { OR: [{ id }, { userId: id }], status: "APPROVED" },
    include: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } },
  });
  if (!seller) throw AppError.notFound("Seller not found");
  const { bankAccountNumber, bankName, mobilePaymentNumber, mobilePaymentProvider, ...publicSeller } = seller as Record<string, unknown>;
  void bankAccountNumber; void bankName; void mobilePaymentNumber; void mobilePaymentProvider;
  return { seller: publicSeller };
}
export async function myPaymentsByStatus(me: AuthUser, status: "PENDING" | "PAID") {
  return { payments: await prisma.payment.findMany({
    where: { userId: me.id, status }, orderBy: { createdAt: "desc" }, take: 100,
  }) };
}
