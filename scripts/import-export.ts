/**
 * Imports Spotify's "Extended streaming history" export.
 *
 *   pnpm import:export ~/Downloads/Spotify\ Extended\ Streaming\ History
 *   pnpm import:export <folder> --dry-run   # report only: no writes, no Spotify calls
 *
 * Reads every Streaming_History_Audio_*.json in the folder, keeps plays of 30s+,
 * fetches track metadata from the Spotify API, and inserts the plays that the poller or
 * an earlier import didn't already save. Safe to re-run.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { closeDb, db, schema } from "@/db";
import { spotifyGet, getAccessToken, type SpotifyTrack } from "@/lib/spotify";
import { upsertTracks } from "@/lib/ingest/catalog";
import { MATCH_WINDOW_MS, planImport, type ExportedPlay, type ImportPlan, type SavedPlay } from "@/lib/ingest/dedupe";

type ExportEntry = {
  ts: string;
  ms_played: number;
  spotify_track_uri: string | null;
};

const MIN_MS = 30_000;
const USAGE = "Usage: pnpm import:export <folder with Streaming_History_Audio_*.json> [--dry-run]";

function loadSavedPlays(): Promise<SavedPlay[]> {
  return db
    .select({ trackId: schema.plays.trackId, playedAt: schema.plays.playedAt, source: schema.plays.source })
    .from(schema.plays);
}

function printMatches(plan: ImportPlan<ExportedPlay>) {
  console.log(`  ${plan.alreadySaved} already saved`);
  const gap = plan.alreadyPolled ? `, at most ${(plan.widestGapMs / 1000).toFixed(1)}s apart` : "";
  console.log(`  ${plan.alreadyPolled} already saved by the poller (window ${MATCH_WINDOW_MS / 1000}s${gap})`);
  const odd = plan.unmatchedPolled;
  if (odd.length === 0) return;
  console.log(`  ${odd.length} polled plays in the export's date range matched nothing, so may end up counted twice:`);
  for (const p of odd.slice(0, 10)) console.log(`    ${p.playedAt.toISOString()}  ${p.trackId}`);
}

async function fetchTracks(ids: string[], token: string): Promise<SpotifyTrack[]> {
  try {
    const res = await spotifyGet<{ tracks: (SpotifyTrack | null)[] }>(`/tracks?ids=${ids.join(",")}`, token);
    return res.tracks.filter((t): t is SpotifyTrack => !!t);
  } catch (err) {
    // Some app tiers can't use the batch endpoint; fall back to one at a time.
    console.warn(`  batch lookup failed (${String(err).slice(0, 80)}), falling back to single lookups`);
    const out: SpotifyTrack[] = [];
    for (const id of ids) {
      try {
        out.push(await spotifyGet<SpotifyTrack>(`/tracks/${id}`, token));
      } catch {
        console.warn(`  skipping unknown track ${id}`);
      }
    }
    return out;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const folders = args.filter((a) => !a.startsWith("--"));
  // Reject unknown flags: a mistyped --dry-run must not turn into a real import.
  if (folders.length !== 1 || args.some((a) => a.startsWith("--") && a !== "--dry-run")) throw new Error(USAGE);
  const [dir] = folders;
  const dryRun = args.includes("--dry-run");

  const files = (await readdir(dir)).filter((f) => /^Streaming_History_Audio_.*\.json$/.test(f)).sort();
  if (files.length === 0) throw new Error(`No Streaming_History_Audio_*.json files in ${dir}`);

  const entries: ExportEntry[] = [];
  for (const f of files) {
    const data = JSON.parse(await readFile(path.join(dir, f), "utf8")) as ExportEntry[];
    entries.push(...data);
  }
  const plays = entries
    .filter((e) => e.spotify_track_uri?.startsWith("spotify:track:") && e.ms_played >= MIN_MS)
    .map((e) => ({ trackId: e.spotify_track_uri!.split(":")[2], playedAt: new Date(e.ts), msPlayed: e.ms_played }));
  console.log(`${entries.length} entries in ${files.length} files → ${plays.length} plays of 30s+`);

  // Only look up tracks we don't already have.
  const known = new Set((await db.select({ id: schema.tracks.id }).from(schema.tracks)).map((r) => r.id));
  const missing = [...new Set(plays.map((p) => p.trackId))].filter((id) => !known.has(id));
  console.log(`${missing.length} tracks need metadata`);

  if (dryRun) {
    const plan = planImport(plays, await loadSavedPlays());
    printMatches(plan);
    console.log(`Dry run, nothing written. An import would add up to ${plan.insert.length} plays.`);
    return;
  }

  for (let i = 0; i < missing.length; i += 50) {
    const token = await getAccessToken();
    const batch = missing.slice(i, i + 50);
    const tracks = await fetchTracks(batch, token);
    await upsertTracks(tracks);
    tracks.forEach((t) => known.add(t.id));
    if (tracks.length < batch.length) console.warn(`  ${batch.length - tracks.length} tracks unresolved`);
    process.stdout.write(`\r  metadata ${Math.min(i + 50, missing.length)}/${missing.length}`);
    await new Promise((r) => setTimeout(r, 150));
  }
  if (missing.length) process.stdout.write("\n");

  // Read saved plays only now: the poller may have saved more while metadata was loading.
  const plan = planImport(plays, await loadSavedPlays());
  printMatches(plan);
  const insertable = plan.insert.filter((p) => known.has(p.trackId));
  let inserted = 0;
  for (let i = 0; i < insertable.length; i += 1000) {
    const rows = await db
      .insert(schema.plays)
      .values(insertable.slice(i, i + 1000).map((p) => ({ ...p, source: "export" as const })))
      .onConflictDoNothing()
      .returning({ id: schema.plays.id });
    inserted += rows.length;
  }
  console.log(`Inserted ${inserted} new plays (${plan.insert.length - insertable.length} skipped for missing metadata)`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closeDb);
