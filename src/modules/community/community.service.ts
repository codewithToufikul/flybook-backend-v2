import { isAdminRole } from "../../shared/auth/permissions";
import { createHash, timingSafeEqual } from "node:crypto";
import type { CommunityRole } from "@prisma/client";
import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { AuthUser } from "../../shared/auth/auth-middleware";
import { stripUndefined } from "../../shared/utils/strip-undefined";
import { notify } from "../notification/notification.service";
import { canModerateCommunity, canPostInCommunity, canViewCommunity, canViewCommunityPost } from "./community.logic";
import type { z } from "zod";
import type { createCommunityPostSchema, createCommunitySchema, updateCommunityPostSchema, updateCommunitySchema } from "./community.schemas";

type CreateCommunityInput = z.infer<typeof createCommunitySchema>;
type UpdateCommunityInput = z.infer<typeof updateCommunitySchema>;
type CreatePostInput = z.infer<typeof createCommunityPostSchema>;
type UpdatePostInput = z.infer<typeof updateCommunityPostSchema>;

const isPlatformAdmin = (me: AuthUser) => me.role === "ADMIN" || me.role === "SUPER_ADMIN";
const hashCode = (code: string) => createHash("sha256").update(code).digest("hex");
function codeMatches(code: string | undefined, hash: string | null): boolean {
  if (!code || !hash) return false;
  const a = Buffer.from(hashCode(code)); const b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function getCommunityOr404(id: string) {
  const community = await prisma.community.findFirst({ where: { id, deletedAt: null } });
  if (!community) throw AppError.notFound("Community not found");
  return community;
}
async function myRole(communityId: string, userId: string): Promise<CommunityRole | null> {
  const member = await prisma.communityMember.findUnique({
    where: { communityId_userId: { communityId, userId } },
    select: { role: true },
  });
  return member?.role ?? null;
}
async function serialize(community: Awaited<ReturnType<typeof getCommunityOr404>>, me: AuthUser) {
  const [memberCount, role] = await Promise.all([
    prisma.communityMember.count({ where: { communityId: community.id } }),
    myRole(community.id, me.id),
  ]);
  return { ...community, memberCount, myRole: role };
}

export async function createCommunity(me: AuthUser, input: CreateCommunityInput) {
  const community = await prisma.$transaction(async (tx) => {
    const created = await tx.community.create({ data: { ...stripUndefined(input), creatorId: me.id } });
    await tx.communityMember.create({ data: { communityId: created.id, userId: me.id, role: "MAIN_ADMIN" } });
    return created;
  });
  return { community: await serialize(community, me) };
}

export async function listCommunities(me: AuthUser) {
  const communities = await prisma.community.findMany({
    where: { deletedAt: null, OR: [{ privacy: "PUBLIC" }, { members: { some: { userId: me.id } } }] },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const mine = new Set((await prisma.communityMember.findMany({ where: { userId: me.id }, select: { communityId: true } })).map((m) => m.communityId));
  const sorted = [...communities].sort((a, b) => Number(mine.has(b.id)) - Number(mine.has(a.id)));
  return { communities: await Promise.all(sorted.map((c) => serialize(c, me))) };
}

export async function getCommunity(me: AuthUser, id: string) {
  const community = await getCommunityOr404(id);
  const role = await myRole(id, me.id);
  if (!canViewCommunity(community.privacy, role, isPlatformAdmin(me))) throw AppError.notFound("Community not found");
  return { community: await serialize(community, me) };
}

export async function updateCommunity(me: AuthUser, id: string, input: UpdateCommunityInput) {
  const community = await getCommunityOr404(id);
  const role = await myRole(id, me.id);
  if (role !== "MAIN_ADMIN" && !isPlatformAdmin(me)) throw AppError.forbidden("Only the main admin can update this community");
  if (input.isVerified !== undefined && !isPlatformAdmin(me)) throw AppError.forbidden("Only platform admin can verify a community");
  const updated = await prisma.community.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
      ...(input.coverUrl !== undefined ? { coverUrl: input.coverUrl } : {}),
      ...(input.privacy !== undefined ? { privacy: input.privacy } : {}),
      ...(input.isVerified !== undefined ? { isVerified: input.isVerified } : {}),
    },
  });
  return { community: await serialize(updated, me) };
}

export async function followCommunity(me: AuthUser, id: string) {
  const community = await getCommunityOr404(id);
  const role = await myRole(id, me.id);
  if (role) return { following: true, myRole: role };
  if (community.privacy === "PRIVATE") throw AppError.forbidden("Private community — invitation required");
  await prisma.communityMember.create({ data: { communityId: id, userId: me.id, role: "MEMBER" } });
  return { following: true, myRole: "MEMBER" as CommunityRole };
}

export async function unfollowCommunity(me: AuthUser, id: string) {
  await getCommunityOr404(id);
  const role = await myRole(id, me.id);
  if (role === "MAIN_ADMIN") throw AppError.badRequest("Main admin cannot leave own community");
  await prisma.communityMember.deleteMany({ where: { communityId: id, userId: me.id } });
  return { following: false };
}

export async function setMemberRole(me: AuthUser, id: string, userId: string, role: "ADMIN" | "EDITOR" | "MEMBER") {
  await getCommunityOr404(id);
  if ((await myRole(id, me.id)) !== "MAIN_ADMIN" && !isPlatformAdmin(me)) throw AppError.forbidden("Only the main admin can manage roles");
  const target = await prisma.communityMember.findUnique({ where: { communityId_userId: { communityId: id, userId } } });
  if (!target) throw AppError.notFound("User is not a member of this community");
  if (target.role === "MAIN_ADMIN") throw AppError.badRequest("Main admin role cannot be changed");
  const updated = await prisma.communityMember.update({ where: { id: target.id }, data: { role } });
  return { member: updated };
}

export async function listMembers(me: AuthUser, id: string) {
  const community = await getCommunityOr404(id);
  const role = await myRole(id, me.id);
  if (!canViewCommunity(community.privacy, role, isPlatformAdmin(me))) throw AppError.notFound("Community not found");
  const members = await prisma.communityMember.findMany({
    where: { communityId: id },
    include: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  return { members };
}

function serializePost(post: { accessCodeHash: string | null } & Record<string, unknown>, likeCount: number, likedByMe: boolean) {
  const { accessCodeHash: _hidden, ...rest } = post;
  return { ...rest, likeCount, likedByMe, hasAccessCode: Boolean(_hidden) };
}

export async function createCommunityPost(me: AuthUser, communityId: string, input: CreatePostInput) {
  await getCommunityOr404(communityId);
  const role = await myRole(communityId, me.id);
  if (!canPostInCommunity(role) && !isPlatformAdmin(me)) throw AppError.forbidden("Only main admin, admin or editor can post here");
  const { accessCode, media, ...rest } = input;
  const post = await prisma.communityPost.create({
    data: {
      ...stripUndefined(rest),
      communityId,
      authorId: me.id,
      ...(media ? { media } : {}),
      ...(accessCode ? { accessCodeHash: hashCode(accessCode) } : {}),
    },
    include: { author: { select: { id: true, name: true, username: true, avatarUrl: true } } },
  });
  return { post: serializePost(post, 0, false) };
}

export async function listCommunityPosts(me: AuthUser, communityId: string, accessCode?: string) {
  const community = await getCommunityOr404(communityId);
  const role = await myRole(communityId, me.id);
  if (!canViewCommunity(community.privacy, role, isPlatformAdmin(me))) throw AppError.notFound("Community not found");
  const posts = await prisma.communityPost.findMany({
    where: { communityId, deletedAt: null },
    include: { author: { select: { id: true, name: true, username: true, avatarUrl: true } } },
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    take: 100,
  });
  const visible = posts.filter((p) => canViewCommunityPost(p.visibility, role, codeMatches(accessCode, p.accessCodeHash), isPlatformAdmin(me)));
  const likes = await prisma.communityPostLike.groupBy({
    by: ["postId"], where: { postId: { in: visible.map((p) => p.id) } }, _count: { _all: true },
  });
  const mine = new Set((await prisma.communityPostLike.findMany({
    where: { userId: me.id, postId: { in: visible.map((p) => p.id) } }, select: { postId: true },
  })).map((l) => l.postId));
  const counts = new Map(likes.map((l) => [l.postId, l._count._all]));
  return { posts: visible.map((p) => serializePost(p, counts.get(p.id) ?? 0, mine.has(p.id))) };
}

async function getPostOr404(postId: string) {
  const post = await prisma.communityPost.findFirst({ where: { id: postId, deletedAt: null } });
  if (!post) throw AppError.notFound("Post not found");
  return post;
}

export async function updateCommunityPost(me: AuthUser, postId: string, input: UpdatePostInput) {
  const post = await getPostOr404(postId);
  const role = await myRole(post.communityId, me.id);
  if (post.authorId !== me.id && !canModerateCommunity(role) && !isPlatformAdmin(me)) throw AppError.forbidden("Not allowed to edit this post");
  const { accessCode, media, ...rest } = input;
  const updated = await prisma.communityPost.update({
    where: { id: postId },
    data: {
      ...(rest.type !== undefined ? { type: rest.type } : {}),
      ...(rest.title !== undefined ? { title: rest.title } : {}),
      ...(rest.content !== undefined ? { content: rest.content } : {}),
      ...(rest.visibility !== undefined ? { visibility: rest.visibility } : {}),
      ...(media !== undefined ? { media } : {}),
      ...(accessCode !== undefined ? { accessCodeHash: hashCode(accessCode) } : {}),
    },
    include: { author: { select: { id: true, name: true, username: true, avatarUrl: true } } },
  });
  return { post: serializePost(updated, 0, false) };
}

export async function deleteCommunityPost(me: AuthUser, postId: string) {
  const post = await getPostOr404(postId);
  const role = await myRole(post.communityId, me.id);
  if (post.authorId !== me.id && !canModerateCommunity(role) && !isPlatformAdmin(me)) throw AppError.forbidden("Not allowed to delete this post");
  await prisma.communityPost.update({ where: { id: postId }, data: { deletedAt: new Date() } });
  return { deleted: true };
}

export async function pinCommunityPost(me: AuthUser, postId: string, pin: boolean) {
  const post = await getPostOr404(postId);
  const role = await myRole(post.communityId, me.id);
  if (!canModerateCommunity(role) && role !== "EDITOR" && !isPlatformAdmin(me)) throw AppError.forbidden("Only community team can pin posts");
  const updated = await prisma.communityPost.update({ where: { id: postId }, data: { isPinned: pin } });
  return { postId: updated.id, isPinned: updated.isPinned };
}

export async function toggleCommunityPostLike(me: AuthUser, postId: string) {
  const post = await getPostOr404(postId);
  const community = await getCommunityOr404(post.communityId);
  const role = await myRole(post.communityId, me.id);
  if (!canViewCommunity(community.privacy, role, isPlatformAdmin(me)) ||
      !canViewCommunityPost(post.visibility, role, false, isPlatformAdmin(me))) {
    throw AppError.notFound("Post not found");
  }
  const existing = await prisma.communityPostLike.findUnique({ where: { postId_userId: { postId, userId: me.id } } });
  if (existing) {
    await prisma.communityPostLike.delete({ where: { id: existing.id } });
  } else {
    await prisma.communityPostLike.create({ data: { postId, userId: me.id } });
    await notify({
      userId: post.authorId, actorId: me.id, type: "COMMUNITY_POST_LIKE",
      title: "Community post like", body: "তোমার community post-এ like দিয়েছে", data: { postId },
    }).catch(() => undefined);
  }
  const likeCount = await prisma.communityPostLike.count({ where: { postId } });
  return { liked: !existing, likeCount };
}

export async function deleteCommunity(me: AuthUser, id: string) {
  const community = await getCommunityOr404(id);
  const role = await myRole(id, me.id);
  if (role !== "MAIN_ADMIN" && !isPlatformAdmin(me)) throw AppError.forbidden("Only main admin can delete the community");
  await prisma.community.update({ where: { id: community.id }, data: { deletedAt: new Date() } });
  return { deleted: true };
}

export async function inviteToCommunity(me: AuthUser, id: string, userId: string) {
  await getCommunityOr404(id);
  const role = await myRole(id, me.id);
  if (!canModerateCommunity(role) && !isPlatformAdmin(me)) throw AppError.forbidden("Only community team can invite");
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, status: true } });
  if (!user || user.status !== "ACTIVE") throw AppError.notFound("User not found");
  const member = await prisma.communityMember.upsert({
    where: { communityId_userId: { communityId: id, userId } },
    create: { communityId: id, userId, role: "MEMBER" },
    update: {},
  });
  await notify({
    userId, actorId: me.id, type: "SYSTEM",
    title: "Community invitation", body: "তোমাকে একটি community-তে যোগ করা হয়েছে", data: { communityId: id },
  }).catch(() => undefined);
  return { member: { id: member.id, role: member.role } };
}

export async function listMyCommunities(me: AuthUser) {
  const memberships = await prisma.communityMember.findMany({
    where: { userId: me.id, community: { deletedAt: null } },
    include: { community: true },
    orderBy: { createdAt: "desc" },
  });
  return {
    communities: await Promise.all(memberships.map(async (m) => ({
      ...(await serialize(m.community, me)),
    }))),
  };
}

export async function listCommunityPostLikes(me: AuthUser, postId: string) {
  const post = await getPostOr404(postId);
  const community = await getCommunityOr404(post.communityId);
  const role = await myRole(post.communityId, me.id);
  if (!canViewCommunity(community.privacy, role, isPlatformAdmin(me))) throw AppError.notFound("Post not found");
  const likes = await prisma.communityPostLike.findMany({
    where: { postId },
    include: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return { users: likes.map((l) => l.user) };
}

export async function communityPostCourse(me: AuthUser, postId: string) {
  const post = await getPostOr404(postId);
  const community = await prisma.community.findUnique({ where: { id: post.communityId } });
  if (!community || community.deletedAt) throw AppError.notFound("Community not found");
  const member = await prisma.communityMember.findUnique({
    where: { communityId_userId: { communityId: community.id, userId: me.id } },
  });
  const canSee = community.privacy === "PUBLIC" || Boolean(member) || isAdminRole(me.role);
  if (!canSee) throw AppError.notFound("Post not found");
  if (post.visibility === "MEMBERS" && !member && !isAdminRole(me.role)) {
    throw AppError.notFound("Post not found");
  }
  if (!post.courseId) throw AppError.notFound("এই post-এর সঙ্গে course নেই");
  const course = await prisma.course.findFirst({
    where: { id: post.courseId, deletedAt: null },
    include: {
      chapters: { include: { lessons: { orderBy: { sortOrder: "asc" } } }, orderBy: { sortOrder: "asc" } },
      exams: { select: { id: true, title: true, type: true, passingScore: true } },
    },
  });
  if (!course) throw AppError.notFound("Course not found");
  const enrolled = await prisma.enrollment.findUnique({
    where: { courseId_userId: { courseId: course.id, userId: me.id } },
  });
  return { course: { ...course, enrolled: Boolean(enrolled) } };
}

export async function adminCommunities() {
  const communities = await prisma.community.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return {
    communities: await Promise.all(communities.map(async (community) => ({
      ...community,
      memberCount: await prisma.communityMember.count({ where: { communityId: community.id } }),
      postCount: await prisma.communityPost.count({ where: { communityId: community.id, deletedAt: null } }),
    }))),
  };
}
