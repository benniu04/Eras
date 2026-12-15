import { isCronAuthorized } from "@/lib/cron-auth";
import { pollRecentlyPlayed } from "@/lib/ingest/poll";

export async function POST(request: Request) {
  if (!isCronAuthorized(request)) return new Response("Unauthorized", { status: 401 });
  try {
    const result = await pollRecentlyPlayed();
    return Response.json(result);
  } catch (err) {
    console.error("poll failed", err);
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
