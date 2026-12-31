import { Worker } from "bullmq";
import nodemailer from "nodemailer";
import { env } from "../../config/env";
import { logger } from "../../config/logger";
import { QUEUE_NAMES, getQueue, queueConnection } from "./queues";
import { SCHEDULED_JOBS, runScheduledJob } from "./scheduled";

/**
 * Push (OneSignal) ও email worker।
 * OneSignal/SMTP config না থাকলে worker চলবে কিন্তু পাঠাবে না — শুধু log।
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

/**
 * OneSignal push — user-কে external_id দিয়ে target করা হয়।
 * App-এ login-এর পর OneSignal.login(userId) ডাকলেই device ওই user-এর সঙ্গে যুক্ত হয়,
 * তাই server-কে FCM token নিজে সামলাতে হয় না।
 */
async function sendPush(job: PushJob): Promise<void> {
  if (!env.ONESIGNAL_APP_ID || !env.ONESIGNAL_API_KEY) {
    logger.debug({ userId: job.userId, title: job.title }, "Push skipped — OneSignal not configured");
    return;
  }
  const isCall = job.data.type === "CALL";
  const response = await fetch("https://api.onesignal.com/notifications", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Key ${env.ONESIGNAL_API_KEY}`,
    },
    body: JSON.stringify({
      app_id: env.ONESIGNAL_APP_ID,
      target_channel: "push",
      include_aliases: { external_id: [job.userId] },
      headings: { en: job.title },
      contents: { en: job.body || job.title },
      data: job.data,
      priority: 10,
      ...(isCall ? { android_channel_id: env.ONESIGNAL_CALL_CHANNEL_ID, ios_sound: "default" } : {}),
    }),
  });
  const result = (await response.json().catch(() => ({}))) as { id?: string; errors?: unknown };
  if (!response.ok || !result.id) {
    // id খালি মানে কোনো subscribed device পাওয়া যায়নি — error নয়, শুধু log
    logger.warn({ userId: job.userId, status: response.status, errors: result.errors }, "OneSignal push not delivered");
  }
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
    new Worker(QUEUE_NAMES.scheduled, async (job) => runScheduledJob(job.name), { connection: queueConnection }),
  );
  // Repeatable job গুলো Redis-এ নিবন্ধন — restart হলেও schedule থাকে
  const scheduledQueue = getQueue(QUEUE_NAMES.scheduled);
  for (const job of SCHEDULED_JOBS) {
    void scheduledQueue
      .upsertJobScheduler(`repeat-${job.name}`, { pattern: job.pattern }, { name: job.name })
      .catch((error: unknown) => logger.warn({ job: job.name, err: error }, "Scheduled job register failed"));
  }
  for (const worker of workers) {
    worker.on("failed", (job, error) => logger.warn({ jobId: job?.id, err: error }, "Queue job failed"));
  }
  logger.info("Push/email/scheduled workers started");
}
export async function closeWorkers(): Promise<void> {
  await Promise.all(workers.map((w) => w.close()));
  workers.length = 0;
}
