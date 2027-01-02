import type { Post, User } from "@prisma/client";
import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { AuthUser } from "../../shared/auth/auth-middleware";
import { canViewPost, isAdminRole } from "./social.logic";
import type { z } from "zod";
import type { createPostSchema, updatePostSchema } from "./social.schemas";
import { notify } from "../notification/notification.service";

type CreatePostInput = z.infer<typeof createPostSchema>;
type UpdatePostInput = z.infer<typeof updatePostSchema>;

const publicAuthorSelect = {
  id: true, name: true, username: true, avatarUrl: true,
} as const;

export function publicUserSummary(user: Pick<User, "id" | "name" | "username" | "avatarUrl" | "bio" | "createdAt">) {
  return {
    id: user.id, name: user.name, username: user.username,
    avatarUrl: user.avatarUrl, bio: user.bio, createdAt: user.createdAt,
  };
}

async function blockedIds(userId: string): Promise<Set<string>> {
  const rows = await prisma.block.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  const ids = new Set<string>();
  for (const row of rows) {
    ids.add(row.blockerId === userId ? row.blockedId : row.blockerId);
  }
  return ids;
}

async function friendIds(userId: string): Promise<Set<string>> {
  const rows = await prisma.friendship.findMany({
    where: {
      status: "ACCEPTED",
      OR: [{ requesterId: userId }, { addresseeId: userId }],
    },
    select: { requesterId: true, addresseeId: true },
  });
  return new Set(
    rows.map((row) => (row.requesterId === userId ? row.addresseeId : row.requesterId)),
  );
}

async function assertUserExists(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, status: true } });
  if (!user || user.status !== "ACTIVE") throw AppError.notFound("User not found");
}

// ─── Friends ────────────────────────────────────────────────────────────────

export async function sendFriendRequest(me: AuthUser, userId: string) {
  if (userId === me.id) throw AppError.badRequest("You cannot send a friend request to yourself");
  await assertUserExists(userId);
  const blocked = await blockedIds(me.id);
  if (blocked.has(userId)) throw AppError.forbidden("Cannot send request to this user");
  const existing = await prisma.friendship.findFirst({
    where: {
      OR: [
        { requesterId: me.id, addresseeId: userId },
        { requesterId: userId, addresseeId: me.id },
      ],
    },
  });
  if (existing) {
    throw AppError.conflict(
      existing.status === "ACCEPTED" ? "Already friends" : "Friend request already pending",
    );
  }
  const friendship = await prisma.friendship.create({
    data: { requesterId: me.id, addresseeId: userId },
  });
  await notify({
    userId, actorId: me.id, type: "FRIEND_REQUEST",
    title: "Friend request", body: "তোমাকে friend request পাঠিয়েছে",
  }).catch(() => undefined);
  return { friendship: { id: friendship.id, status: friendship.status } };
}

export async function listFriendRequests(me: AuthUser, direction: "received" | "sent") {
  const rows = await prisma.friendship.findMany({
    where:
      direction === "received"
        ? { addresseeId: me.id, status: "PENDING" }
        : { requesterId: me.id, status: "PENDING" },
    include: {
      requester: { select: { ...publicAuthorSelect, bio: true, createdAt: true } },
      addressee: { select: { ...publicAuthorSelect, bio: true, createdAt: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return {
    requests: rows.map((row) => ({
      id: row.id,
      status: row.status,
      createdAt: row.createdAt,
      user: publicUserSummary(direction === "received" ? row.requester : row.addressee),
    })),
  };
}

export async function respondFriendRequest(me: AuthUser, requestId: string, accept: boolean) {
  const row = await prisma.friendship.findUnique({ where: { id: requestId } });
  if (!row || row.addresseeId !== me.id || row.status !== "PENDING") {
    throw AppError.notFound("Friend request not found");
  }
  if (accept) {
    const updated = await prisma.friendship.update({
      where: { id: requestId },
      data: { status: "ACCEPTED" },
    });
    await notify({
      userId: row.requesterId, actorId: me.id, type: "FRIEND_ACCEPTED",
      title: "Friend request accepted", body: "তোমার friend request accept করেছে",
    }).catch(() => undefined);
    return { friendship: { id: updated.id, status: updated.status } };
  }
  await prisma.friendship.delete({ where: { id: requestId } });
  return { message: "Friend request rejected" };
}

export async function cancelFriendRequest(me: AuthUser, requestId: string) {
  const result = await prisma.friendship.deleteMany({
    where: { id: requestId, requesterId: me.id, status: "PENDING" },
  });
  if (result.count === 0) throw AppError.notFound("Friend request not found");
  return { message: "Friend request cancelled" };
}

export async function listFriends(me: AuthUser) {
  const ids = await friendIds(me.id);
  const users = await prisma.user.findMany({
    where: { id: { in: [...ids] }, status: "ACTIVE" },
    orderBy: { name: "asc" },
  });
  return { friends: users.map(publicUserSummary) };
}

export async function unfriend(me: AuthUser, userId: string) {
  const result = await prisma.friendship.deleteMany({
    where: {
      status: "ACCEPTED",
      OR: [
        { requesterId: me.id, addresseeId: userId },
        { requesterId: userId, addresseeId: me.id },
      ],
    },
  });
  if (result.count === 0) throw AppError.notFound("Friendship not found");
  return { message: "Unfriended" };
}

// ─── Blocks ─────────────────────────────────────────────────────────────────

export async function blockUser(me: AuthUser, userId: string) {
  if (userId === me.id) throw AppError.badRequest("You cannot block yourself");
  await assertUserExists(userId);
  await prisma.$transaction([
    prisma.block.upsert({
      where: { blockerId_blockedId: { blockerId: me.id, blockedId: userId } },
      create: { blockerId: me.id, blockedId: userId },
      update: {},
    }),
    prisma.friendship.deleteMany({
      where: {
        OR: [
          { requesterId: me.id, addresseeId: userId },
          { requesterId: userId, addresseeId: me.id },
        ],
      },
    }),
  ]);
  return { message: "User blocked" };
}

export async function unblockUser(me: AuthUser, userId: string) {
  await prisma.block.deleteMany({ where: { blockerId: me.id, blockedId: userId } });
  return { message: "User unblocked" };
}

export async function listBlocked(me: AuthUser) {
  const rows = await prisma.block.findMany({
    where: { blockerId: me.id },
    include: { blocked: true },
    orderBy: { createdAt: "desc" },
  });
  return { blocked: rows.map((row) => publicUserSummary(row.blocked)) };
}

// ─── People / search ────────────────────────────────────────────────────────

export async function listPeople(
  me: AuthUser,
  query: { search?: string; cursor?: string; limit: number },
) {
  const blocked = await blockedIds(me.id);
  const friends = await friendIds(me.id);
  const users = await prisma.user.findMany({
    where: {
      status: "ACTIVE",
      id: { notIn: [me.id, ...blocked] },
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { username: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
  });
  const hasMore = users.length > query.limit;
  const page = hasMore ? users.slice(0, query.limit) : users;
  return {
    people: page.map((user) => ({
      ...publicUserSummary(user),
      isFriend: friends.has(user.id),
    })),
    nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
  };
}

// ─── Posts ──────────────────────────────────────────────────────────────────

async function serializePosts(posts: (Post & { author: { id: string; name: string; username: string | null; avatarUrl: string | null } })[], viewerId: string) {
  const postIds = posts.map((post) => post.id);
  const [reactionCounts, commentCounts, shareCounts, myReactions] = await Promise.all([
    prisma.postReaction.groupBy({ by: ["postId", "type"], where: { postId: { in: postIds } }, _count: true }),
    prisma.postComment.groupBy({ by: ["postId"], where: { postId: { in: postIds }, deletedAt: null }, _count: true }),
    prisma.post.groupBy({ by: ["sharedPostId"], where: { sharedPostId: { in: postIds }, deletedAt: null }, _count: true }),
    prisma.postReaction.findMany({ where: { postId: { in: postIds }, userId: viewerId } }),
  ]);
  return posts.map((post) => ({
    id: post.id,
    kind: post.kind,
    content: post.content,
    media: post.media,
    category: post.category,
    privacy: post.privacy,
    sharedPostId: post.sharedPostId,
    author: post.author,
    reactions: Object.fromEntries(
      reactionCounts.filter((r) => r.postId === post.id).map((r) => [r.type, r._count]),
    ),
    commentCount: commentCounts.find((c) => c.postId === post.id)?._count ?? 0,
    shareCount: shareCounts.find((s) => s.sharedPostId === post.id)?._count ?? 0,
    myReaction: myReactions.find((r) => r.postId === post.id)?.type ?? null,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  }));
}

export async function createPost(me: AuthUser, input: CreatePostInput) {
  if (input.kind !== "OPINION" && !isAdminRole(me.role)) {
    throw AppError.forbidden("Only admin can create this kind of post");
  }
  const post = await prisma.post.create({
    data: {
      authorId: me.id,
      kind: input.kind,
      privacy: input.privacy,
      ...(input.content ? { content: input.content } : {}),
      ...(input.media ? { media: input.media } : {}),
      ...(input.category ? { category: input.category } : {}),
    },
    include: { author: { select: publicAuthorSelect } },
  });
  const [serialized] = await serializePosts([post], me.id);
  return { post: serialized };
}

export async function getFeed(me: AuthUser, query: { cursor?: string; limit: number }) {
  const [blocked, friends] = await Promise.all([blockedIds(me.id), friendIds(me.id)]);
  const posts = await prisma.post.findMany({
    where: {
      deletedAt: null,
      authorId: { notIn: [...blocked] },
      OR: [
        { privacy: "PUBLIC" },
        { authorId: me.id },
        { privacy: "FRIENDS", authorId: { in: [...friends] } },
      ],
    },
    include: { author: { select: publicAuthorSelect } },
    orderBy: { createdAt: "desc" },
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
  });
  const hasMore = posts.length > query.limit;
  const page = hasMore ? posts.slice(0, query.limit) : posts;
  return {
    posts: await serializePosts(page, me.id),
    nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
  };
}

async function loadVisiblePost(me: AuthUser, postId: string) {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    include: { author: { select: publicAuthorSelect } },
  });
  if (!post || post.deletedAt) throw AppError.notFound("Post not found");
  const [blocked, friends] = await Promise.all([blockedIds(me.id), friendIds(me.id)]);
  const visible = canViewPost(post, me, {
    isFriend: friends.has(post.authorId),
    isBlockedEitherWay: blocked.has(post.authorId),
  });
  if (!visible) throw AppError.notFound("Post not found");
  return post;
}

export async function getPost(me: AuthUser, postId: string) {
  const post = await loadVisiblePost(me, postId);
  const [serialized] = await serializePosts([post], me.id);
  return { post: serialized };
}

export async function updatePost(me: AuthUser, postId: string, input: UpdatePostInput) {
  const post = await prisma.post.findUnique({ where: { id: postId } });
  if (!post || post.deletedAt) throw AppError.notFound("Post not found");
  if (post.authorId !== me.id) throw AppError.forbidden("Only the author can edit this post");
  const updated = await prisma.post.update({
    where: { id: postId },
    data: {
      ...(input.content !== undefined ? { content: input.content } : {}),
      ...(input.privacy !== undefined ? { privacy: input.privacy } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
    },
    include: { author: { select: publicAuthorSelect } },
  });
  const [serialized] = await serializePosts([updated], me.id);
  return { post: serialized };
}

export async function deletePost(me: AuthUser, postId: string) {
  const post = await prisma.post.findUnique({ where: { id: postId } });
  if (!post || post.deletedAt) throw AppError.notFound("Post not found");
  if (post.authorId !== me.id && !isAdminRole(me.role)) {
    throw AppError.forbidden("Only the author or admin can delete this post");
  }
  await prisma.post.update({ where: { id: postId }, data: { deletedAt: new Date() } });
  return { message: "Post deleted" };
}

export async function reactToPost(me: AuthUser, postId: string, type: string) {
  const post = await loadVisiblePost(me, postId);
  const existing = await prisma.postReaction.findUnique({
    where: { postId_userId: { postId, userId: me.id } },
  });
  if (existing && existing.type === type) {
    await prisma.postReaction.delete({ where: { id: existing.id } });
    return { myReaction: null };
  }
  const reaction = await prisma.postReaction.upsert({
    where: { postId_userId: { postId, userId: me.id } },
    create: { postId, userId: me.id, type: type as never },
    update: { type: type as never },
  });
  await notify({
    userId: post.authorId, actorId: me.id, type: "POST_REACTION",
    title: "Post reaction", body: "তোমার post-এ reaction দিয়েছে", data: { postId },
  }).catch(() => undefined);
  return { myReaction: reaction.type };
}

export async function addComment(me: AuthUser, postId: string, content: string, parentId?: string) {
  const post = await loadVisiblePost(me, postId);
  if (parentId) {
    const parent = await prisma.postComment.findFirst({ where: { id: parentId, postId, deletedAt: null } });
    if (!parent) throw AppError.notFound("Parent comment not found");
  }
  const comment = await prisma.postComment.create({
    data: { postId, authorId: me.id, content, ...(parentId ? { parentId } : {}) },
    include: { author: { select: publicAuthorSelect } },
  });
  await notify({
    userId: post.authorId, actorId: me.id, type: "POST_COMMENT",
    title: "New comment", body: "তোমার post-এ comment করেছে", data: { postId },
  }).catch(() => undefined);
  return { comment };
}

export async function listComments(me: AuthUser, postId: string, query: { cursor?: string; limit: number }) {
  await loadVisiblePost(me, postId);
  const comments = await prisma.postComment.findMany({
    where: { postId, deletedAt: null },
    include: { author: { select: publicAuthorSelect } },
    orderBy: { createdAt: "asc" },
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
  });
  const hasMore = comments.length > query.limit;
  const page = hasMore ? comments.slice(0, query.limit) : comments;
  return { comments: page, nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null };
}

export async function deleteComment(me: AuthUser, commentId: string) {
  const comment = await prisma.postComment.findUnique({
    where: { id: commentId },
    include: { post: { select: { authorId: true } } },
  });
  if (!comment || comment.deletedAt) throw AppError.notFound("Comment not found");
  if (comment.authorId !== me.id && comment.post.authorId !== me.id && !isAdminRole(me.role)) {
    throw AppError.forbidden("Cannot delete this comment");
  }
  await prisma.postComment.update({ where: { id: commentId }, data: { deletedAt: new Date() } });
  return { message: "Comment deleted" };
}

export async function sharePost(me: AuthUser, postId: string, message?: string) {
  const original = await loadVisiblePost(me, postId);
  if (original.privacy !== "PUBLIC") {
    throw AppError.forbidden("Only public posts can be shared");
  }
  const post = await prisma.post.create({
    data: {
      authorId: me.id,
      sharedPostId: original.sharedPostId ?? original.id,
      ...(message ? { content: message } : {}),
    },
    include: { author: { select: publicAuthorSelect } },
  });
  const [serialized] = await serializePosts([post], me.id);
  return { post: serialized };
}

// ─── Reports / referral ─────────────────────────────────────────────────────

export async function createReport(
  me: AuthUser,
  input: { targetType: "USER" | "POST" | "COMMENT"; targetId: string; reason: string; description?: string },
) {
  const report = await prisma.report.create({
    data: {
      reporterId: me.id,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason,
      ...(input.description ? { description: input.description } : {}),
    },
  });
  const admins = await prisma.user.findMany({
    where: { OR: [{ role: { in: ["ADMIN", "SUPER_ADMIN"] } }, { adminPermissions: { has: "reports.review" } }] },
    select: { id: true },
    take: 20,
  });
  await Promise.all(admins.map((admin) => notify({
    userId: admin.id, actorId: me.id, type: "SYSTEM",
    title: "New report", body: `${input.targetType} report এসেছে: ${input.reason}`,
  }).catch(() => undefined)));
  return { report: { id: report.id, status: report.status } };
}

export async function myReferrals(me: AuthUser) {
  const users = await prisma.user.findMany({
    where: { referredById: me.id },
    orderBy: { createdAt: "desc" },
  });
  return { referrals: users.map(publicUserSummary), total: users.length };
}

export async function listUserPosts(me: AuthUser, userId: string) {
  const friends = await friendIds(me.id);
  const posts = await prisma.post.findMany({
    where: {
      authorId: userId,
      deletedAt: null,
      ...(userId === me.id
        ? {}
        : { OR: [{ privacy: "PUBLIC" as const }, ...(friends.has(userId) ? [{ privacy: "FRIENDS" as const }] : [])] }),
    },
    include: { author: { select: publicAuthorSelect } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return { posts: await serializePosts(posts, me.id) };
}

export async function listUserFriends(userId: string) {
  const ids = await friendIds(userId);
  const users = await prisma.user.findMany({
    where: { id: { in: [...ids] }, status: "ACTIVE" },
    orderBy: { name: "asc" },
  });
  return { friends: users.map(publicUserSummary) };
}

export async function listReactions(me: AuthUser, postId: string) {
  await loadVisiblePost(me, postId);
  const reactions = await prisma.postReaction.findMany({
    where: { postId },
    include: { user: { select: publicAuthorSelect } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return { reactions: reactions.map((r) => ({ type: r.type, user: r.user })) };
}

export async function globalSearch(me: AuthUser, query: string) {
  const blocked = await blockedIds(me.id);
  const [users, posts, books, pdfBooks] = await Promise.all([
    prisma.user.findMany({
      where: {
        status: "ACTIVE",
        id: { notIn: [...blocked, me.id] },
        OR: [
          { name: { contains: query, mode: "insensitive" } },
          { username: { contains: query, mode: "insensitive" } },
        ],
      },
      take: 20,
    }),
    prisma.post.findMany({
      where: { privacy: "PUBLIC", deletedAt: null, content: { contains: query, mode: "insensitive" } },
      include: { author: { select: publicAuthorSelect } },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.book.findMany({
      where: { deletedAt: null, title: { contains: query, mode: "insensitive" } },
      take: 20,
    }),
    prisma.pdfBook.findMany({
      where: { title: { contains: query, mode: "insensitive" } },
      take: 20,
    }),
  ]);
  return { users: users.map(publicUserSummary), posts: await serializePosts(posts, me.id), books, pdfBooks };
}

export async function nearbyUsers(me: AuthUser, latitude: number, longitude: number, maxMeters = 5000) {
  const blocked = await blockedIds(me.id);
  const users = await prisma.user.findMany({
    where: { status: "ACTIVE", latitude: { not: null }, longitude: { not: null }, id: { notIn: [...blocked, me.id] } },
    take: 500,
  });
  const toRad = (d: number) => (d * Math.PI) / 180;
  const distance = (lat: number, lng: number) => {
    const dLat = toRad(lat - latitude);
    const dLng = toRad(lng - longitude);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(latitude)) * Math.cos(toRad(lat)) * Math.sin(dLng / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };
  return {
    users: users
      .map((user) => ({ ...publicUserSummary(user), distanceMeters: Math.round(distance(user.latitude as number, user.longitude as number)) }))
      .filter((user) => user.distanceMeters <= maxMeters)
      .sort((a, b) => a.distanceMeters - b.distanceMeters)
      .slice(0, 50),
  };
}

export async function editComment(me: AuthUser, commentId: string, content: string) {
  const comment = await prisma.postComment.findUnique({ where: { id: commentId } });
  if (!comment || comment.deletedAt) throw AppError.notFound("Comment not found");
  if (comment.authorId !== me.id) throw AppError.forbidden("Only the author can edit this comment");
  const updated = await prisma.postComment.update({
    where: { id: commentId },
    data: { content },
    include: { author: { select: publicAuthorSelect } },
  });
  return { comment: updated };
}

export async function listPostsByKind(me: AuthUser, kind: string, category?: string) {
  const posts = await prisma.post.findMany({
    where: {
      kind: kind as never,
      privacy: "PUBLIC",
      deletedAt: null,
      ...(category ? { category } : {}),
    },
    include: { author: { select: publicAuthorSelect } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return { posts: await serializePosts(posts, me.id) };
}

export async function presenceOf(me: AuthUser, userIds: string[]) {
  const { isOnline } = await import("../../infra/socket/socket");
  return { presence: userIds.slice(0, 100).map((userId) => ({ userId, online: isOnline(userId) })) };
}
