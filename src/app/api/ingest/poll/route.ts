import { after } from "next/server";
import { isCronAuthorized } from "@/lib/cron-auth";
import { rebuildEras } from "@/lib/eras/rebuild";
import { pollRecentlyPlayed } from "@/lib/ingest/poll";
import { paintEras } from "@/lib/palette";

// The rebuild runs after the response, but still counts against this limit.
export const maxDuration = 300;

/**
 * Saves new plays and responds, then rebuilds eras so every number on the site counts them.
 * The rebuild reloads all history, too slow to keep the cron call waiting on. Titles are
 * left to the nightly rebuild, which calls Claude; until then an era keeps its previous
 * title (see rebuildEras).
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
  if (result.inserted > 0) after(rebuildAfterPoll);
  return Response.json(result);
}

/** The plays are already saved; a failed rebuild only means eras lag until the next one. */
async function rebuildAfterPoll() {
  try {
    await rebuildEras();
    const { errors } = await paintEras({ limit: 5 });
    if (errors.length) console.error("painting after poll failed", errors);
  } catch (err) {
    console.error("rebuild after poll failed", err);
  }
}
