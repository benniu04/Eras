import { isCronAuthorized } from "@/lib/cron-auth";
import { rebuildEras } from "@/lib/eras/rebuild";
import { pollRecentlyPlayed } from "@/lib/ingest/poll";
import { paintEras } from "@/lib/palette";

/**
 * Saves new plays, then rebuilds eras so every number on the site counts them. Titles
 * are left to the nightly rebuild, which calls Claude; until then an era keeps its
 * previous title (see rebuildEras).
 */
export async function POST(request: Request) {
  if (!isCronAuthorized(request)) return new Response("Unauthorized", { status: 401 });
  let result;
  try {
    result = await pollRecentlyPlayed();
  } catch (err) {
    console.error("poll failed", err);
    return Response.json({ error: String(err) }, { status: 500 });
  }
  if (result.inserted === 0) return Response.json(result);

  // The plays are saved either way; a failed rebuild only means eras lag until the next one.
  try {
    const r = await rebuildEras();
    const p = await paintEras({ limit: 5 });
    return Response.json({ ...result, rebuilt: { eras: r.eras.length, weeks: r.weeks.length, errors: p.errors } });
  } catch (err) {
    console.error("rebuild after poll failed", err);
    return Response.json({ ...result, rebuildError: String(err) });
  }
}
