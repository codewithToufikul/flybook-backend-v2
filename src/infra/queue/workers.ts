import { Worker } from "bullmq";
import { readFileSync } from "node:fs";
import nodemailer from "nodemailer";
import { env } from "../../config/env";
import { logger } from "../../config/logger";
import { prisma } from "../db/prisma";
import { QUEUE_NAMES, queueConnection } from "./queues";

/**
 * Push (FCM) ও email worker।
 * Firebase/SMTP config না থাকলে worker চলবে কিন্তু পাঠাবে না — শুধু log।
 * আসল credential .env-এ, code-এ কখনো নয়।
 */
interface PushJob {
  userId: string;
  title: string;
  body: string;
  data: Record<string, string>;
}
interface EmailJob {
  to: string;
  subject: string;
  text: string;
}

let firebaseApp: import("firebase-admin/app").App | null = null;
async function getFirebaseApp() {
  if (!env.FIREBASE_SERVICE_ACCOUNT_PATH) return null;
  if (firebaseApp) return firebaseApp;
  const { initializeApp, cert } = await import("firebase-admin/app");
  const serviceAccount = JSON.parse(readFileSync(env.FIREBASE_SERVICE_ACCOUNT_PATH, "utf8")) as Record<string, string>;
  firebaseApp = initializeApp({ credential: cert(serviceAccount) });
  return firebaseApp;
}

async function sendPush(job: PushJob): Promise<void> {
  const app = await getFirebaseApp();
  if (!app) {
    logger.debug({ userId: job.userId, title: job.title }, "Push skipped — Firebase not configured");
    return;
  }
  const devices = await prisma.device.findMany({
    where: { userId: job.userId, fcmToken: { not: null } },
    select: { id: true, fcmToken: true },
  });
  const tokens = devices.map((d) => d.fcmToken).filter((t): t is string => Boolean(t));
  if (tokens.length === 0) return;
  const { getMessaging } = await import("firebase-admin/messaging");
  const isCall = job.data.type === "CALL";
  const response = await getMessaging(app).sendEachForMulticast({
    tokens,
    ...(isCall ? {} : { notification: { title: job.title, body: job.body } }),
    data: { ...job.data, title: job.title, body: job.body },
    android: { priority: "high" },
    apns: {
      headers: { "apns-priority": "10", ...(isCall ? { "apns-push-type": "voip" } : {}) },
      payload: { aps: { sound: "default", contentAvailable: true } },
    },
  });
  // মৃত token মুছে ফেলো — পুরনো code-এ এটা ছিল না
  const deadIds = response.responses
    .map((r, i) => (!r.success && r.error?.code === "messaging/registration-token-not-registered" ? devices[i]?.id : undefined))
    .filter((id): id is string => Boolean(id));
  if (deadIds.length > 0) await prisma.device.deleteMany({ where: { id: { in: deadIds } } });
}

async function sendEmail(job: EmailJob): Promise<void> {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
    logger.debug({ to: job.to, subject: job.subject }, "Email skipped — SMTP not configured");
    return;
  }
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  await transporter.sendMail({
    from: env.SMTP_FROM ?? env.SMTP_USER,
    to: job.to,
    subject: job.subject,
    text: job.text,
  });
}

const workers: Worker[] = [];
export function startWorkers(): void {
  workers.push(
    new Worker<PushJob>(QUEUE_NAMES.notifications, async (job) => sendPush(job.data), { connection: queueConnection }),
    new Worker<EmailJob>(QUEUE_NAMES.email, async (job) => sendEmail(job.data), { connection: queueConnection }),
  );
  for (const worker of workers) {
    worker.on("failed", (job, error) => logger.warn({ jobId: job?.id, err: error }, "Queue job failed"));
  }
  logger.info("Push/email workers started");
}
export async function closeWorkers(): Promise<void> {
  await Promise.all(workers.map((w) => w.close()));
  workers.length = 0;
}
