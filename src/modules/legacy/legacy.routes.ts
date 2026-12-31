import { Router } from "express";

/**
 * Legacy compat layer।
 * পুরনো app-এর বিপজ্জনক endpoint গুলো v2-তে ফিরবে না — 410 Gone দিয়ে
 * পরিষ্কার জানিয়ে দেওয়া হয়, যাতে পুরনো client চুপচাপ ভুল না করে।
 * বাকি পুরনো route-এর mapping: docs/phase-13-completion.md
 */
const REMOVED: Array<[string, string]> = [
  ["POST", "/wallet/set-balance"],
  ["POST", "/wallet/add-coins"],
  ["POST", "/upload/s3-direct"],
  ["POST", "/eps/complete-from-client"],
  ["GET", "/diagnostics"],
];

export function createLegacyRouter(): Router {
  const router = Router();
  for (const [method, path] of REMOVED) {
    const handler = (_req: unknown, res: { status: (code: number) => { json: (body: unknown) => void } }) => {
      res.status(410).json({
        success: false,
        error: { code: "LEGACY_REMOVED", message: "এই endpoint v2-তে নেই — নতুন API ব্যবহার করো (/api/v2)" },
      });
    };
    if (method === "GET") router.get(path, handler as never);
    else router.post(path, handler as never);
  }
  return router;
}
