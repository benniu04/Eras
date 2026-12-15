import { isCronAuthorized } from "@/lib/cron-auth";
import { rebuildEras } from "@/lib/eras/rebuild";

/** Recomputes eras from all saved plays. Run nightly by Vercel Cron (see vercel.json). */
async function handle(request: Request) {
  if (!isCronAuthorized(request)) return new Response("Unauthorized", { status: 401 });
  try {
    const started = Date.now();
    const r = await rebuildEras();
    return Response.json({
      plays: r.totalPlays,
      weeks: r.weeks.length,
      eras: r.eras.length,
      discoveries: r.discoveries.length,
      ongoingEraStart: r.eras.find((e) => e.ongoing)?.startDate ?? null,
      reusedTitles: r.cachedNarratives,
      ms: Date.now() - started,
    });
  } catch (err) {
    console.error("era rebuild failed", err);
    return Response.json({ error: String(err) }, { status: 500 });
  }
}

// Vercel Cron calls GET; POST is there for manual runs.
export const GET = handle;
export const POST = handle;
