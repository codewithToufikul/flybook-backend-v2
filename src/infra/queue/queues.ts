import { Queue } from "bullmq";
import { env } from "../../config/env";

/**
 * BullMQ queue registry — Phase 1-এ শুধু কাঠামো।
 * আসল queue (push, email, sms, pdf, reminder) সংশ্লিষ্ট phase-এ যোগ হবে।
 * BullMQ-র জন্য maxRetriesPerRequest: null সহ আলাদা connection দরকার।
 */
export const queueConnection = {
  url: env.REDIS_URL,
  maxRetriesPerRequest: null,
} as const;

export const QUEUE_NAMES = {
  notifications: "notifications",
  email: "email",
  sms: "sms",
  media: "media",
  scheduled: "scheduled",
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

const queues = new Map<QueueName, Queue>();

export function getQueue(name: QueueName): Queue {
  let queue = queues.get(name);
  if (!queue) {
    queue = new Queue(name, {
      connection: queueConnection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: { count: 1000 },
        removeOnFail: { count: 5000 },
      },
    });
    queues.set(name, queue);
  }
  return queue;
}

export async function closeQueues(): Promise<void> {
  await Promise.all([...queues.values()].map((queue) => queue.close()));
  queues.clear();
}
