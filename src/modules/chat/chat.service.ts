import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { AuthUser } from "../../shared/auth/auth-middleware";
import { emitToConversation, emitToUser, isOnline } from "../../infra/socket/socket";
import { notify } from "../notification/notification.service";
import { directKey } from "./chat.logic";
import type { z } from "zod";
import type { groupConversationSchema, sendMessageSchema } from "./chat.schemas";

const publicUser = { id: true, name: true, username: true, avatarUrl: true, lastSeenAt: true } as const;

async function assertNotBlocked(meId: string, otherId: string): Promise<void> {
  const block = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: meId, blockedId: otherId },
        { blockerId: otherId, blockedId: meId },
      ],
    },
  });
  if (block) throw AppError.forbidden("Messaging is not allowed with this user");
}

async function getParticipant(conversationId: string, userId: string) {
  const participant = await prisma.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
  });
  if (!participant) throw AppError.notFound("Conversation not found");
  return participant;
}

async function serializeConversation(conversationId: string, meId: string) {
  const conversation = await prisma.conversation.findUniqueOrThrow({
    where: { id: conversationId },
    include: {
      participants: { include: { user: { select: publicUser } } },
      messages: {
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 1,
        include: { sender: { select: publicUser } },
      },
    },
  });
  const me = conversation.participants.find((p) => p.userId === meId);
  const unreadCount = await prisma.message.count({
    where: {
      conversationId,
      senderId: { not: meId },
      deletedAt: null,
      ...(me?.lastReadAt ? { createdAt: { gt: me.lastReadAt } } : {}),
    },
  });
  return {
    id: conversation.id,
    type: conversation.type,
    title: conversation.title,
    lastMessageAt: conversation.lastMessageAt,
    participants: conversation.participants.map((p) => ({
      user: p.user,
      role: p.role,
      online: isOnline(p.userId),
    })),
    lastMessage: conversation.messages[0] ?? null,
    unreadCount,
  };
}

export async function getOrCreateDirectConversation(me: AuthUser, otherId: string) {
  if (otherId === me.id) throw AppError.badRequest("Cannot message yourself");
  const other = await prisma.user.findFirst({ where: { id: otherId, status: "ACTIVE" } });
  if (!other) throw AppError.notFound("User not found");
  await assertNotBlocked(me.id, otherId);
  const key = directKey(me.id, otherId);
  const existing = await prisma.conversation.findUnique({ where: { directKey: key } });
  if (existing) return { conversation: await serializeConversation(existing.id, me.id) };
  const conversation = await prisma.$transaction(async (tx) => {
    const created = await tx.conversation.create({
      data: { type: "DIRECT", directKey: key, createdById: me.id },
    });
    await tx.conversationParticipant.createMany({
      data: [
        { conversationId: created.id, userId: me.id, role: "ADMIN" },
        { conversationId: created.id, userId: otherId, role: "MEMBER" },
      ],
    });
    return created;
  });
  return { conversation: await serializeConversation(conversation.id, me.id) };
}

export async function createGroupConversation(me: AuthUser, input: z.infer<typeof groupConversationSchema>) {
  const memberIds = [...new Set(input.memberIds.filter((id) => id !== me.id))];
  const users = await prisma.user.findMany({ where: { id: { in: memberIds }, status: "ACTIVE" }, select: { id: true } });
  if (users.length !== memberIds.length) throw AppError.badRequest("One or more members not found");
  const conversation = await prisma.$transaction(async (tx) => {
    const created = await tx.conversation.create({
      data: { type: "GROUP", title: input.title, createdById: me.id },
    });
    await tx.conversationParticipant.createMany({
      data: [
        { conversationId: created.id, userId: me.id, role: "ADMIN" },
        ...memberIds.map((userId) => ({ conversationId: created.id, userId, role: "MEMBER" as const })),
      ],
    });
    return created;
  });
  return { conversation: await serializeConversation(conversation.id, me.id) };
}

export async function listConversations(me: AuthUser) {
  const participations = await prisma.conversationParticipant.findMany({
    where: { userId: me.id },
    include: { conversation: { select: { id: true, lastMessageAt: true, createdAt: true } } },
    orderBy: { conversation: { lastMessageAt: "desc" } },
    take: 100,
  });
  const conversations = await Promise.all(participations.map((p) => serializeConversation(p.conversationId, me.id)));
  return { conversations };
}

export async function listMessages(me: AuthUser, conversationId: string, query: { cursor?: string; limit: number }) {
  await getParticipant(conversationId, me.id);
  const messages = await prisma.message.findMany({
    where: { conversationId, deletedAt: null },
    include: { sender: { select: publicUser } },
    orderBy: { createdAt: "desc" },
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
  });
  const hasMore = messages.length > query.limit;
  const page = hasMore ? messages.slice(0, query.limit) : messages;
  return { messages: page.reverse(), nextCursor: hasMore ? page[0]?.id ?? null : null };
}

export async function sendMessage(me: AuthUser, conversationId: string, input: z.infer<typeof sendMessageSchema>) {
  await getParticipant(conversationId, me.id);
  const conversation = await prisma.conversation.findUniqueOrThrow({
    where: { id: conversationId },
    include: { participants: { select: { userId: true, muted: true } } },
  });
  if (conversation.type === "DIRECT") {
    const other = conversation.participants.find((p) => p.userId !== me.id);
    if (other) await assertNotBlocked(me.id, other.userId);
  }
  if (input.replyToId) {
    const reply = await prisma.message.findFirst({ where: { id: input.replyToId, conversationId } });
    if (!reply) throw AppError.badRequest("Reply target not in this conversation");
  }
  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({
      data: {
        conversationId,
        senderId: me.id,
        type: input.type,
        ...(input.text ? { text: input.text } : {}),
        ...(input.mediaUrl ? { mediaUrl: input.mediaUrl } : {}),
         ...(input.replyToId ? { replyToId: input.replyToId } : {}),
        ...(input.mentionedPostId ? { mentionedPostId: input.mentionedPostId } : {}),
      },
      include: { sender: { select: publicUser } },
    });
    await tx.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: created.createdAt } });
    await tx.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId: me.id } },
      data: { lastReadAt: created.createdAt },
    });
    return created;
  });
  emitToConversation(conversationId, "message:new", { message });
  for (const participant of conversation.participants) {
    if (participant.userId === me.id) continue;
    emitToUser(participant.userId, "message:new", { message });
    if (!participant.muted) {
      await notify({
        userId: participant.userId,
        actorId: me.id,
        type: "MESSAGE",
        title: message.sender.name,
        body: input.text?.slice(0, 120) ?? "Sent an attachment",
        data: { conversationId, messageId: message.id },
      }).catch(() => undefined);
    }
  }
  return { message };
}

export async function editMessage(me: AuthUser, messageId: string, text: string) {
  const message = await prisma.message.findFirst({ where: { id: messageId, deletedAt: null } });
  if (!message) throw AppError.notFound("Message not found");
  if (message.senderId !== me.id) throw AppError.forbidden("Only the sender can edit this message");
  const updated = await prisma.message.update({
    where: { id: messageId },
    data: { text, editedAt: new Date() },
    include: { sender: { select: publicUser } },
  });
  emitToConversation(message.conversationId, "message:updated", { message: updated });
  return { message: updated };
}

export async function deleteMessage(me: AuthUser, messageId: string) {
  const message = await prisma.message.findFirst({ where: { id: messageId, deletedAt: null } });
  if (!message) throw AppError.notFound("Message not found");
  if (message.senderId !== me.id) throw AppError.forbidden("Only the sender can delete this message");
  await prisma.message.update({ where: { id: messageId }, data: { deletedAt: new Date(), text: null, mediaUrl: null } });
  emitToConversation(message.conversationId, "message:deleted", { messageId, conversationId: message.conversationId });
  return { deleted: true };
}

export async function markConversationRead(me: AuthUser, conversationId: string) {
  await getParticipant(conversationId, me.id);
  const now = new Date();
  await prisma.conversationParticipant.update({
    where: { conversationId_userId: { conversationId, userId: me.id } },
    data: { lastReadAt: now },
  });
  emitToConversation(conversationId, "message:read", { conversationId, userId: me.id, readAt: now });
  return { readAt: now };
}

export async function unreadMessageCount(me: AuthUser) {
  const participations = await prisma.conversationParticipant.findMany({
    where: { userId: me.id },
    select: { conversationId: true, lastReadAt: true },
  });
  let total = 0;
  for (const p of participations) {
    total += await prisma.message.count({
      where: {
        conversationId: p.conversationId,
        senderId: { not: me.id },
        deletedAt: null,
        ...(p.lastReadAt ? { createdAt: { gt: p.lastReadAt } } : {}),
      },
    });
  }
  return { unreadCount: total };
}

export async function toggleMute(me: AuthUser, conversationId: string) {
  const participant = await getParticipant(conversationId, me.id);
  const updated = await prisma.conversationParticipant.update({
    where: { conversationId_userId: { conversationId, userId: me.id } },
    data: { muted: !participant.muted },
  });
  return { muted: updated.muted };
}

export async function addGroupMember(me: AuthUser, conversationId: string, userId: string) {
  const conversation = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!conversation || conversation.type !== "GROUP") throw AppError.notFound("Group not found");
  const participant = await getParticipant(conversationId, me.id);
  if (participant.role !== "ADMIN") throw AppError.forbidden("Only group admin can add members");
  const member = await prisma.conversationParticipant.upsert({
    where: { conversationId_userId: { conversationId, userId } },
    create: { conversationId, userId, role: "MEMBER" },
    update: {},
  });
  emitToUser(userId, "conversation:added", { conversationId });
  return { member: { userId: member.userId, role: member.role } };
}

export async function removeGroupMember(me: AuthUser, conversationId: string, userId: string) {
  const conversation = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!conversation || conversation.type !== "GROUP") throw AppError.notFound("Group not found");
  const participant = await getParticipant(conversationId, me.id);
  if (participant.role !== "ADMIN" && userId !== me.id) throw AppError.forbidden("Only group admin can remove members");
  await prisma.conversationParticipant.deleteMany({ where: { conversationId, userId } });
  return { removed: true };
}

export async function leaveConversation(me: AuthUser, conversationId: string) {
  await getParticipant(conversationId, me.id);
  await prisma.conversationParticipant.delete({
    where: { conversationId_userId: { conversationId, userId: me.id } },
  });
  return { left: true };
}

export async function deleteConversation(me: AuthUser, conversationId: string) {
  await getParticipant(conversationId, me.id);
  await prisma.conversationParticipant.delete({
    where: { conversationId_userId: { conversationId, userId: me.id } },
  });
  return { deleted: true };
}
