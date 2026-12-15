import { isCronAuthorized } from "@/lib/cron-auth";
import { rebuildEras } from "@/lib/eras/rebuild";
import { narrateEras } from "@/lib/narrate";
import { paintEras } from "@/lib/palette";

// Rebuilding is quick, but writing titles for many new eras (e.g. right after importing
// your history) takes a while. Eras over the per-run limit are written on later runs.
export const maxDuration = 300;
const NARRATE_LIMIT_PER_RUN = 20;

/** Recomputes eras from all saved plays and writes titles for new or changed ones. Run nightly by Vercel Cron. */
async function handle(request: Request) {
  if (!isCronAuthorized(request)) return new Response("Unauthorized", { status: 401 });
  try {
    const started = Date.now();
    const r = await rebuildEras();
    const p = await paintEras();
    const n = await narrateEras({ limit: NARRATE_LIMIT_PER_RUN });
    return Response.json({
      plays: r.totalPlays,
      weeks: r.weeks.length,
      eras: r.eras.length,
      discoveries: r.discoveries.length,
      ongoingEraStart: r.eras.find((e) => e.ongoing)?.startDate ?? null,
      titles: { unchanged: n.alreadyWritten, written: n.written, template: n.fallback, deferred: n.skipped },
      palettes: p.extracted,
      errors: [...p.errors, ...n.errors],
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
