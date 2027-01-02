import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { env } from "../../config/env";
import { logger } from "../../config/logger";
import { verifyAccessToken } from "../../shared/auth/tokens";
import { prisma } from "../db/prisma";

/**
 * Socket.IO — Phase 5: handshake-এ JWT বাধ্যতামূলক।
 * পুরনো code-এ auth ছিল না, client-এর পাঠানো userId বিশ্বাস করা হতো।
 * এখন identity শুধু token থেকে; room-এ join-এর আগে membership যাচাই হয়।
 */
let ioInstance: Server | null = null;
const presence = new Map<string, number>();

export function getIo(): Server | null {
  return ioInstance;
}
export function userRoom(userId: string): string {
  return `user:${userId}`;
}
export function conversationRoom(conversationId: string): string {
  return `conversation:${conversationId}`;
}
export function emitToUser(userId: string, event: string, payload: unknown): void {
  ioInstance?.to(userRoom(userId)).emit(event, payload);
}
export function channelRoom(channelId: string): string {
  return `channel:${channelId}`;
}
export function emitToChannel(channelId: string, event: string, payload: unknown): void {
  getIo()?.to(channelRoom(channelId)).emit(event, payload);
}
export function emitToConversation(conversationId: string, event: string, payload: unknown): void {
  ioInstance?.to(conversationRoom(conversationId)).emit(event, payload);
}
export function isOnline(userId: string): boolean {
  return (presence.get(userId) ?? 0) > 0;
}

interface SocketData {
  userId: string;
  role: string;
}

export function createSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: { origin: env.CORS_ORIGINS, credentials: true },
    transports: ["websocket", "polling"],
  });
  ioInstance = io;

  io.use((socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ??
      socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, "");
    if (!token) {
      next(new Error("Access token required"));
      return;
    }
    try {
      const payload = verifyAccessToken(token);
      (socket.data as SocketData).userId = payload.sub;
      (socket.data as SocketData).role = payload.role;
      next();
    } catch {
      next(new Error("Invalid or expired access token"));
    }
  });

  io.on("connection", (socket: Socket) => {
    const userId = (socket.data as SocketData).userId;
    void socket.join(userRoom(userId));
    presence.set(userId, (presence.get(userId) ?? 0) + 1);
    if (presence.get(userId) === 1) io.emit("presence:online", { userId });
    socket.emit("connected", { userId });

    socket.on("conversation:join", async (conversationId: unknown, ack?: (r: unknown) => void) => {
      if (typeof conversationId !== "string") return ack?.({ ok: false, error: "conversationId required" });
      const member = await prisma.conversationParticipant.findUnique({
        where: { conversationId_userId: { conversationId, userId } },
      });
      if (!member) return ack?.({ ok: false, error: "Not a participant" });
      await socket.join(conversationRoom(conversationId));
      return ack?.({ ok: true });
    });

    socket.on("channel:join", async (channelId: unknown, ack?: (r: unknown) => void) => {
      if (typeof channelId !== "string") return ack?.({ ok: false, error: "channelId required" });
      const channel = await prisma.channel.findUnique({ where: { id: channelId }, select: { status: true, creatorId: true } });
      if (!channel || (channel.status !== "APPROVED" && channel.creatorId !== userId)) {
        return ack?.({ ok: false, error: "Channel not found" });
      }
      await socket.join(channelRoom(channelId));
      return ack?.({ ok: true });
    });
    socket.on("channel:leave", async (channelId: unknown) => {
      if (typeof channelId === "string") await socket.leave(channelRoom(channelId));
    });

    socket.on("conversation:leave", async (conversationId: unknown) => {
      if (typeof conversationId === "string") await socket.leave(conversationRoom(conversationId));
    });

    socket.on("message:send", async (payload: unknown, ack?: (r: unknown) => void) => {
      const data = payload as { conversationId?: unknown; text?: unknown; mediaUrl?: unknown };
      if (typeof data?.conversationId !== "string" || (typeof data.text !== "string" && typeof data.mediaUrl !== "string")) {
        return ack?.({ ok: false, error: "conversationId and text/mediaUrl required" });
      }
      const member = await prisma.conversationParticipant.findUnique({
        where: { conversationId_userId: { conversationId: data.conversationId, userId } },
      });
      if (!member) return ack?.({ ok: false, error: "Not a participant" });
      const others = await prisma.conversationParticipant.findMany({
        where: { conversationId: data.conversationId, userId: { not: userId } },
      });
      const blocked = await prisma.block.findFirst({
        where: { OR: others.flatMap((other) => [
          { blockerId: userId, blockedId: other.userId },
          { blockerId: other.userId, blockedId: userId },
        ]) },
      });
      if (blocked && others.length === 1) return ack?.({ ok: false, error: "Blocked" });
      const message = await prisma.message.create({
        data: {
          conversationId: data.conversationId,
          senderId: userId,
          type: typeof data.mediaUrl === "string" ? "IMAGE" : "TEXT",
          ...(typeof data.text === "string" ? { text: data.text.slice(0, 10000) } : {}),
          ...(typeof data.mediaUrl === "string" ? { mediaUrl: data.mediaUrl } : {}),
        },
        include: { sender: { select: { id: true, name: true, username: true, avatarUrl: true } } },
      });
      await prisma.conversation.update({
        where: { id: data.conversationId },
        data: { lastMessageAt: new Date() },
      }).catch(() => undefined);
      io.to(conversationRoom(data.conversationId)).emit("message:new", { message });
      const { notify } = await import("../../modules/notification/notification.service");
      for (const other of others) {
        if (!other.muted) {
          await notify({
            userId: other.userId, type: "MESSAGE",
            title: message.sender.name,
            body: typeof data.text === "string" ? data.text.slice(0, 120) : "একটা ছবি পাঠিয়েছে",
            data: { conversationId: data.conversationId },
          }).catch(() => undefined);
        }
      }
      return ack?.({ ok: true, message });
    });

    socket.on("typing:start", (conversationId: unknown) => {
      if (typeof conversationId !== "string") return;
      if (!socket.rooms.has(conversationRoom(conversationId))) return;
      socket.to(conversationRoom(conversationId)).emit("typing:start", { conversationId, userId });
    });
    socket.on("typing:stop", (conversationId: unknown) => {
      if (typeof conversationId !== "string") return;
      if (!socket.rooms.has(conversationRoom(conversationId))) return;
      socket.to(conversationRoom(conversationId)).emit("typing:stop", { conversationId, userId });
    });

    socket.on("disconnect", () => {
      const count = (presence.get(userId) ?? 1) - 1;
      if (count <= 0) {
        presence.delete(userId);
        io.emit("presence:offline", { userId });
        void prisma.user.update({ where: { id: userId }, data: { lastSeenAt: new Date() } }).catch(() => undefined);
      } else {
        presence.set(userId, count);
      }
      logger.debug({ socketId: socket.id, userId }, "Socket disconnected");
    });
  });

  return io;
}
