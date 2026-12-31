import type { NotificationType, Prisma } from "@prisma/client";
import { prisma } from "../../infra/db/prisma";
import { emitToUser } from "../../infra/socket/socket";
import { getQueue, QUEUE_NAMES } from "../../infra/queue/queues";
import { logger } from "../../config/logger";
import type { AuthUser } from "../../shared/auth/auth-middleware";
import { AppError } from "../../shared/errors/AppError";

export interface NotifyInput {
  userId: string;
  actorId?: string;
  type: NotificationType;
  title: string;
  body?: string;
  data?: Record<string, string>;
  push?: boolean;
  /** Call-এর মতো জরুরি push-এ data-only/high priority লাগে */
  pushData?: Record<string, string>;
}

/** Notification তৈরি: DB + socket + push queue। নিজেকে notify করা হয় না। */
export async function notify(input: NotifyInput): Promise<void> {
  if (input.actorId && input.actorId === input.userId) return;
  const notification = await prisma.notification.create({
    data: {
      userId: input.userId,
      ...(input.actorId ? { actorId: input.actorId } : {}),
      type: input.type,
      title: input.title,
      ...(input.body ? { body: input.body } : {}),
      ...(input.data ? { data: input.data as Prisma.InputJsonValue } : {}),
    },
  });
  emitToUser(input.userId, "notification:new", { notification });
  if (input.push !== false) {
    await getQueue(QUEUE_NAMES.notifications)
      .add("push", {
        userId: input.userId,
        title: input.title,
        body: input.body ?? "",
        data: { ...(input.data ?? {}), ...(input.pushData ?? {}), type: input.type },
      })
      .catch((error: unknown) => logger.warn({ err: error }, "Push queue add failed"));
  }
}

export async function listNotifications(me: AuthUser, limit: number) {
  return {
    notifications: await prisma.notification.findMany({
      where: { userId: me.id },
      include: { actor: { select: { id: true, name: true, username: true, avatarUrl: true } } },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(limit, 1), 100),
    }),
  };
}

export async function unreadNotificationCount(me: AuthUser) {
  return { unreadCount: await prisma.notification.count({ where: { userId: me.id, readAt: null } }) };
}

export async function markNotificationsRead(me: AuthUser, ids?: string[]) {
  const result = await prisma.notification.updateMany({
    where: { userId: me.id, readAt: null, ...(ids?.length ? { id: { in: ids } } : {}) },
    data: { readAt: new Date() },
  });
  emitToUser(me.id, "notification:read", { count: result.count });
  return { markedRead: result.count };
}

export async function deleteNotification(me: AuthUser, id: string) {
  const result = await prisma.notification.deleteMany({ where: { id, userId: me.id } });
  if (result.count === 0) throw AppError.notFound("Notification not found");
  return { deleted: true };
}
