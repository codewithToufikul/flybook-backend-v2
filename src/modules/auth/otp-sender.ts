import { env } from "../../config/env";
import { logger } from "../../config/logger";
import type { OtpPurpose } from "@prisma/client";

export interface OtpSender {
  send(identifier: string, purpose: OtpPurpose, code: string): Promise<void>;
}

/**
 * Phase 2: development-এ console-এ OTP দেখায় যাতে তুমি test করতে পারো।
 * আসল email/SMS sender notification phase-এ (queue দিয়ে) আসবে।
 * Production-এ console delivery env validation-এই বন্ধ।
 */
export const otpSender: OtpSender = {
  async send(identifier, purpose, code) {
    if (env.OTP_DELIVERY === "console") {
      logger.info({ identifier, purpose, otp: code }, "DEV OTP (console delivery)");
      return;
    }
    if (env.OTP_DELIVERY === "email") {
      const { getQueue, QUEUE_NAMES } = await import("../../infra/queue/queues");
      await getQueue(QUEUE_NAMES.email).add("otp", {
        to: identifier,
        subject: "FlyBook verification code",
        text: `Your FlyBook verification code is ${code}. It expires soon. If you did not request this, ignore this email.`,
      });
    }
  },
};
