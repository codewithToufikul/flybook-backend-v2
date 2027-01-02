import { prisma } from "../db/prisma";
import { logger } from "../../config/logger";
import { notify } from "../../modules/notification/notification.service";
import { autoReleaseExpired } from "../../modules/jobs/jobs.service";

/**
 * নিয়মিত কাজ — আগে node-cron-এ server timezone-এ চলত, restart-এ হারাত।
 * এখন BullMQ repeatable job: Redis-এ থাকে, একাধিক instance-এও একবারই চলে।
 */

/** Library বইয়ের return reminder — প্রতিদিন সকাল ৯টা (Asia/Dhaka)। Onindo-তে reminder নেই। */
export async function bookReturnReminders(): Promise<number> {
  const soon = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const transfers = await prisma.bookTransfer.findMany({
    where: {
      returnedAt: null,
      dueAt: { not: null, lt: soon },
      OR: [
        { lastReminderAt: null },
        { lastReminderAt: { lt: new Date(Date.now() - 20 * 60 * 60 * 1000) } },
      ],
    },
    include: { book: { select: { title: true, type: true } } },
    take: 200,
  });
  let sent = 0;
  for (const transfer of transfers) {
    if (transfer.book.type !== "LIBRARY" || !transfer.dueAt) continue;
    const overdue = transfer.dueAt < new Date();
    await notify({
      userId: transfer.toUserId,
      type: "SYSTEM",
      title: overdue ? "বই ফেরতের সময় পেরিয়ে গেছে" : "বই ফেরতের reminder",
      body: `"${transfer.book.title}" বইটা ${overdue ? "ফেরত দেওয়ার সময় পেরিয়ে গেছে" : "কালকের মধ্যে ফেরত দাও"}`,
      data: { bookId: transfer.bookId },
    }).catch(() => undefined);
    await prisma.bookTransfer.update({
      where: { id: transfer.id },
      data: { lastReminderAt: new Date() },
    }).catch(() => undefined);
    await prisma.bookTransfer.update({
      where: { id: transfer.id },
      data: { lastReminderAt: new Date() },
    }).catch(() => undefined);
    sent += 1;
  }
  return sent;
}

/** ওষুধের alarm — প্রতি মিনিটে Asia/Dhaka সময় মিলিয়ে। */
export async function medicineAlarms(): Promise<number> {
  const dhakaTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date());
  const alarms = await prisma.vaultAlarm.findMany({ where: { active: true }, take: 500 });
  let sent = 0;
  for (const alarm of alarms) {
    const slots = Array.isArray(alarm.slots) ? (alarm.slots as Array<{ time?: string }>) : [];
    if (!slots.some((slot) => slot.time === dhakaTime)) continue;
    const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
    const sentKey = `${dayKey} ${dhakaTime}`;
    if (alarm.lastSentKey === sentKey) continue;
    await prisma.vaultAlarm.update({ where: { id: alarm.id }, data: { lastSentKey: sentKey } });
    await notify({
      userId: alarm.userId,
      type: "SYSTEM",
      title: alarm.title,
      body: alarm.message ?? `${alarm.medicineName} খাওয়ার সময় হয়েছে`,
      data: { alarmId: alarm.id },
    }).catch(() => undefined);
    sent += 1;
  }
  return sent;
}

export const SCHEDULED_JOBS = [
  { name: "book-return-reminders", pattern: "0 3 * * *", run: bookReturnReminders }, // 09:00 Asia/Dhaka
  { name: "medicine-alarms", pattern: "* * * * *", run: medicineAlarms },
  { name: "escrow-auto-release", pattern: "0 * * * *", run: () => autoReleaseExpired() },
] as const;

export async function runScheduledJob(name: string): Promise<void> {
  const job = SCHEDULED_JOBS.find((entry) => entry.name === name);
  if (!job) return;
  const count = await job.run();
  if (count > 0) logger.info({ job: name, count }, "Scheduled job done");
}
