import { randomUUID } from "node:crypto";
import { RtcRole, RtcTokenBuilder } from "agora-token";
import { env } from "../../config/env";
import { directKey } from "../chat/chat.logic";
import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { AuthUser } from "../../shared/auth/auth-middleware";
import { emitToUser } from "../../infra/socket/socket";
import { notify } from "../notification/notification.service";
import { logger } from "../../config/logger";
import type { z } from "zod";
import type { startCallSchema } from "./call.schemas";

const publicUser = { id: true, name: true, username: true, avatarUrl: true } as const;
const RING_TIMEOUT_MS = 45_000;

/** Agora RTC token — credential .env-এ; না থাকলে token null, call signaling তবু চলবে। */
export function buildAgoraToken(channel: string, userId: string): string | null {
  if (!env.AGORA_APP_ID || !env.AGORA_APP_CERTIFICATE) return null;
  const expireSeconds = 3600;
  return RtcTokenBuilder.buildTokenWithUserAccount(
    env.AGORA_APP_ID,
    env.AGORA_APP_CERTIFICATE,
    channel,
    userId,
    RtcRole.PUBLISHER,
    expireSeconds,
    expireSeconds,
  );
}

async function assertNotBlocked(meId: string, otherId: string): Promise<void> {
  const block = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: meId, blockedId: otherId },
        { blockerId: otherId, blockedId: meId },
      ],
    },
  });
  if (block) throw AppError.forbidden("Calling is not allowed with this user");
}

async function getCallOr404(id: string) {
  const call = await prisma.callSession.findUnique({
    where: { id },
    include: { caller: { select: publicUser }, callee: { select: publicUser } },
  });
  if (!call) throw AppError.notFound("Call not found");
  return call;
}

function serialize(call: Awaited<ReturnType<typeof getCallOr404>>, meId: string) {
  return {
    ...call,
    agoraAppId: env.AGORA_APP_ID ?? null,
    agoraToken: buildAgoraToken(call.agoraChannel, meId),
  };
}

/** Ring timeout: 45 সেকেন্ডে উত্তর না এলে MISSED। */
function scheduleRingTimeout(callId: string): void {
  setTimeout(() => {
    void (async () => {
      const call = await prisma.callSession.findUnique({ where: { id: callId } });
      if (!call || call.status !== "RINGING") return;
      const updated = await prisma.callSession.update({
        where: { id: callId },
        data: { status: "MISSED", endedAt: new Date() },
      });
      emitToUser(updated.callerId, "call:missed", { callId });
      emitToUser(updated.calleeId, "call:missed", { callId });
    })().catch((error: unknown) => logger.warn({ err: error }, "Call ring timeout failed"));
  }, RING_TIMEOUT_MS).unref();
}

export async function startCall(me: AuthUser, input: z.infer<typeof startCallSchema>) {
  if (input.calleeId === me.id) throw AppError.badRequest("Cannot call yourself");
  const callee = await prisma.user.findFirst({ where: { id: input.calleeId, status: "ACTIVE" } });
  if (!callee) throw AppError.notFound("User not found");
  await assertNotBlocked(me.id, input.calleeId);
  const busy = await prisma.callSession.findFirst({
    where: {
      status: { in: ["RINGING", "ACCEPTED"] },
      OR: [{ callerId: input.calleeId }, { calleeId: input.calleeId }],
    },
  });
  if (busy) throw AppError.conflict("User is busy on another call");
  const channel = `flybook_${randomUUID().replace(/-/g, "")}`;
  const call = await prisma.callSession.create({
    data: {
      callerId: me.id,
      calleeId: input.calleeId,
      type: input.type,
      agoraChannel: channel,
      ...(input.conversationId ? { conversationId: input.conversationId } : {}),
    },
    include: { caller: { select: publicUser }, callee: { select: publicUser } },
  });
  scheduleRingTimeout(call.id);
  emitToUser(input.calleeId, "call:incoming", { call: serialize(call, input.calleeId) });
  await notify({
    userId: input.calleeId,
    actorId: me.id,
    type: "CALL",
    title: call.caller.name,
    body: input.type === "VIDEO" ? "Incoming video call" : "Incoming audio call",
    data: { callId: call.id, callType: input.type, agoraChannel: channel },
    pushData: { callId: call.id, callerId: me.id, callerName: call.caller.name, callType: input.type },
  }).catch(() => undefined);
  return { call: serialize(call, me.id) };
}

export async function acceptCall(me: AuthUser, id: string) {
  const call = await getCallOr404(id);
  if (call.calleeId !== me.id) throw AppError.forbidden("Only the callee can accept");
  if (call.status !== "RINGING") throw AppError.conflict(`Call is ${call.status.toLowerCase()}`);
  const updated = await prisma.callSession.update({
    where: { id },
    data: { status: "ACCEPTED", answeredAt: new Date() },
    include: { caller: { select: publicUser }, callee: { select: publicUser } },
  });
  emitToUser(call.callerId, "call:accepted", { callId: id });
  return { call: serialize(updated, me.id) };
}

export async function rejectCall(me: AuthUser, id: string) {
  const call = await getCallOr404(id);
  if (call.calleeId !== me.id) throw AppError.forbidden("Only the callee can reject");
  if (call.status !== "RINGING") throw AppError.conflict(`Call is ${call.status.toLowerCase()}`);
  const updated = await prisma.callSession.update({
    where: { id },
    data: { status: "REJECTED", endedAt: new Date() },
    include: { caller: { select: publicUser }, callee: { select: publicUser } },
  });
  emitToUser(call.callerId, "call:rejected", { callId: id });
  return { call: serialize(updated, me.id) };
}

export async function endCall(me: AuthUser, id: string) {
  const call = await getCallOr404(id);
  if (call.callerId !== me.id && call.calleeId !== me.id) throw AppError.forbidden("Not a participant of this call");
  if (["ENDED", "REJECTED", "MISSED", "FAILED"].includes(call.status)) {
    return { call: serialize(call, me.id) };
  }
  const endedAt = new Date();
  const durationSeconds = call.answeredAt
    ? Math.max(0, Math.round((endedAt.getTime() - call.answeredAt.getTime()) / 1000))
    : 0;
  const updated = await prisma.callSession.update({
    where: { id },
    data: { status: call.status === "RINGING" ? "MISSED" : "ENDED", endedAt, durationSeconds },
    include: { caller: { select: publicUser }, callee: { select: publicUser } },
  });
  const otherId = call.callerId === me.id ? call.calleeId : call.callerId;
  emitToUser(otherId, "call:ended", { callId: id, durationSeconds });
  // Call history chat-এর ভেতরেও message হিসেবে থাকে
  const conversation = await prisma.conversation.findUnique({
    where: { directKey: directKey(call.callerId, call.calleeId) },
    select: { id: true },
  });
  if (conversation) {
    const label = updated.status === "MISSED"
      ? "Missed call"
      : `${call.type === "VIDEO" ? "Video" : "Audio"} call · ${durationSeconds}s`;
    await prisma.message.create({
      data: { conversationId: conversation.id, senderId: call.callerId, type: "CALL", text: label },
    }).catch(() => undefined);
    await prisma.conversation.update({
      where: { id: conversation.id }, data: { lastMessageAt: new Date() },
    }).catch(() => undefined);
  }
  return { call: serialize(updated, me.id) };
}

export async function getCall(me: AuthUser, id: string) {
  const call = await getCallOr404(id);
  if (call.callerId !== me.id && call.calleeId !== me.id) throw AppError.notFound("Call not found");
  return { call: serialize(call, me.id) };
}

export async function listCalls(me: AuthUser) {
  return {
    calls: await prisma.callSession.findMany({
      where: { OR: [{ callerId: me.id }, { calleeId: me.id }] },
      include: { caller: { select: publicUser }, callee: { select: publicUser } },
      orderBy: { startedAt: "desc" },
      take: 100,
    }),
  };
}
