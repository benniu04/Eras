import { timingSafeEqual } from "node:crypto";
import { pollRecentlyPlayed } from "@/lib/ingest/poll";

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function POST(request: Request) {
  if (!authorized(request)) return new Response("Unauthorized", { status: 401 });
  try {
    const result = await pollRecentlyPlayed();
    return Response.json(result);
  } catch (err) {
    console.error("poll failed", err);
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
