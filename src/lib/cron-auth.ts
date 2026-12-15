import { timingSafeEqual } from "node:crypto";

/**
 * True if the request carries `Authorization: Bearer <CRON_SECRET>`. Vercel Cron sends
 * this header automatically when CRON_SECRET is set; the GitHub Action sends it too.
 */
export function isCronAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
