import { stripUndefined } from "../../shared/utils/strip-undefined";
import { emitToChannel } from "../../infra/socket/socket";
import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { AuthUser } from "../../shared/auth/auth-middleware";
import type { z } from "zod";
import type { channelMessageSchema, createChannelSchema, updateChannelSchema } from "./channel.schemas";

const isPlatformAdmin = (me: AuthUser) => me.role === "ADMIN" || me.role === "SUPER_ADMIN";

async function getChannelOr404(id: string) {
  const channel = await prisma.channel.findFirst({ where: { id, deletedAt: null } });
  if (!channel) throw AppError.notFound("Channel not found");
  return channel;
}
async function isMember(channelId: string, userId: string): Promise<boolean> {
  return Boolean(await prisma.channelMember.findUnique({ where: { channelId_userId: { channelId, userId } } }));
}
async function serialize(channel: Awaited<ReturnType<typeof getChannelOr404>>, me: AuthUser) {
  const [memberCount, joined] = await Promise.all([
    prisma.channelMember.count({ where: { channelId: channel.id } }),
    isMember(channel.id, me.id),
  ]);
  return { ...channel, memberCount, joined };
}

export async function createChannel(me: AuthUser, input: z.infer<typeof createChannelSchema>) {
  const channel = await prisma.$transaction(async (tx) => {
    const created = await tx.channel.create({
      data: { ...stripUndefined(input), creatorId: me.id, status: isPlatformAdmin(me) ? "APPROVED" : "PENDING", isOfficial: isPlatformAdmin(me) },
    });
    await tx.channelMember.create({ data: { channelId: created.id, userId: me.id } });
    return created;
  });
  return { channel: await serialize(channel, me) };
}

export async function listChannels(me: AuthUser) {
  const channels = await prisma.channel.findMany({
    where: { deletedAt: null, status: "APPROVED" },
    orderBy: [{ isPinned: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
    take: 100,
  });
  return { channels: await Promise.all(channels.map((c) => serialize(c, me))) };
}

export async function listChannelsAdmin(me: AuthUser) {
  const channels = await prisma.channel.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return { channels: await Promise.all(channels.map((c) => serialize(c, me))) };
}

export async function getChannel(me: AuthUser, id: string) {
  const channel = await getChannelOr404(id);
  if (channel.status !== "APPROVED" && channel.creatorId !== me.id && !isPlatformAdmin(me)) throw AppError.notFound("Channel not found");
  return { channel: await serialize(channel, me) };
}

export async function updateChannel(me: AuthUser, id: string, input: z.infer<typeof updateChannelSchema>) {
  const channel = await getChannelOr404(id);
  const adminOnly = input.status !== undefined || input.isOfficial !== undefined || input.isPinned !== undefined || input.sortOrder !== undefined;
  if (adminOnly && !isPlatformAdmin(me)) throw AppError.forbidden("Only platform admin can change status/official/pin/order");
  if (channel.creatorId !== me.id && !isPlatformAdmin(me)) throw AppError.forbidden("Only the channel creator or platform admin can update");
  const updated = await prisma.channel.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      ...(input.isOfficial !== undefined ? { isOfficial: input.isOfficial } : {}),
      ...(input.isPinned !== undefined ? { isPinned: input.isPinned } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    },
  });
  return { channel: await serialize(updated, me) };
}

export async function deleteChannel(me: AuthUser, id: string) {
  const channel = await getChannelOr404(id);
  if (channel.creatorId !== me.id && !isPlatformAdmin(me)) throw AppError.forbidden("Only the channel creator or platform admin can delete");
  await prisma.channel.update({ where: { id }, data: { deletedAt: new Date() } });
  return { deleted: true };
}

export async function joinChannel(me: AuthUser, id: string) {
  const channel = await getChannelOr404(id);
  if (channel.status !== "APPROVED" && !isPlatformAdmin(me)) throw AppError.notFound("Channel not found");
  await prisma.channelMember.upsert({
    where: { channelId_userId: { channelId: id, userId: me.id } },
    create: { channelId: id, userId: me.id },
    update: {},
  });
  return { joined: true };
}

export async function leaveChannel(me: AuthUser, id: string) {
  const channel = await getChannelOr404(id);
  if (channel.creatorId === me.id) throw AppError.badRequest("Channel creator cannot leave own channel");
  await prisma.channelMember.deleteMany({ where: { channelId: id, userId: me.id } });
  return { joined: false };
}

export async function listChannelMessages(me: AuthUser, id: string, limit: number) {
  const channel = await getChannelOr404(id);
  if (channel.status !== "APPROVED" && channel.creatorId !== me.id && !isPlatformAdmin(me)) throw AppError.notFound("Channel not found");
  const messages = await prisma.channelMessage.findMany({
    where: { channelId: id, deletedAt: null },
    include: { sender: { select: { id: true, name: true, username: true, avatarUrl: true } } },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(limit, 1), 100),
  });
  return { messages: messages.reverse() };
}

export async function postChannelMessage(me: AuthUser, id: string, input: z.infer<typeof channelMessageSchema>) {
  const channel = await getChannelOr404(id);
  if (channel.status !== "APPROVED" && !isPlatformAdmin(me)) throw AppError.notFound("Channel not found");
  // Official channel-এ শুধু creator/platform admin post করতে পারবে; সাধারণ channel-এ member-রা।
  const canPost = isPlatformAdmin(me) || channel.creatorId === me.id || (!channel.isOfficial && (await isMember(id, me.id)));
  if (!canPost) throw AppError.forbidden(channel.isOfficial ? "Only channel owner/admin can post in an official channel" : "Join the channel before posting");
  const message = await prisma.channelMessage.create({
    data: { channelId: id, senderId: me.id, ...(input.text ? { text: input.text } : {}), ...(input.mediaUrl ? { mediaUrl: input.mediaUrl } : {}) },
    include: { sender: { select: { id: true, name: true, username: true, avatarUrl: true } } },
  });
  emitToChannel(id, "channel:new_message", { channelId: id, message });
  return { message };
}

export async function listChannelMembers(me: AuthUser, id: string) {
  const channel = await getChannelOr404(id);
  if (channel.status !== "APPROVED" && channel.creatorId !== me.id && !isPlatformAdmin(me)) throw AppError.notFound("Channel not found");
  const members = await prisma.channelMember.findMany({
    where: { channelId: id },
    include: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  return { members: members.map((m) => m.user), memberCount: members.length };
}

export async function updateChannelMessage(me: AuthUser, channelId: string, messageId: string, text: string) {
  const message = await prisma.channelMessage.findFirst({ where: { id: messageId, channelId, deletedAt: null } });
  if (!message) throw AppError.notFound("Message not found");
  if (message.senderId !== me.id) throw AppError.forbidden("Only the sender can edit this message");
  const updated = await prisma.channelMessage.update({ where: { id: messageId }, data: { text } });
  return { message: updated };
}

export async function deleteChannelMessage(me: AuthUser, channelId: string, messageId: string) {
  const channel = await getChannelOr404(channelId);
  const message = await prisma.channelMessage.findFirst({ where: { id: messageId, channelId, deletedAt: null } });
  if (!message) throw AppError.notFound("Message not found");
  if (message.senderId !== me.id && channel.creatorId !== me.id && !isPlatformAdmin(me)) throw AppError.forbidden("Not allowed to delete this message");
  await prisma.channelMessage.update({ where: { id: messageId }, data: { deletedAt: new Date() } });
  return { deleted: true };
}

export async function broadcastToFeed(me: AuthUser, channelId: string, messageId: string) {
  const channel = await getChannelOr404(channelId);
  if (channel.creatorId !== me.id && !isPlatformAdmin(me)) throw AppError.forbidden("শুধু channel owner broadcast করতে পারে");
  const message = await prisma.channelMessage.findFirst({ where: { id: messageId, channelId, deletedAt: null } });
  if (!message) throw AppError.notFound("Message not found");
  const post = await prisma.post.create({
    data: {
      authorId: me.id,
      kind: "ADMIN",
      privacy: "PUBLIC",
      content: message.text ?? channel.name,
      category: "channel",
    },
  });
  return { post };
}
export async function getChannelMessage(me: AuthUser, channelId: string, messageId: string) {
  await listChannelMessages(me, channelId, 1);
  const message = await prisma.channelMessage.findFirst({
    where: { id: messageId, channelId, deletedAt: null },
    include: { sender: { select: { id: true, name: true, username: true, avatarUrl: true } } },
  });
  if (!message) throw AppError.notFound("Message not found");
  return { message };
}
