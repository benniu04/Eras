/**
 * Imports Spotify's "Extended streaming history" export.
 *
 *   pnpm import:export ~/Downloads/Spotify\ Extended\ Streaming\ History
 *
 * Reads every Streaming_History_Audio_*.json in the folder, keeps plays of 30s+,
 * fetches track metadata from the Spotify API, and inserts plays. Safe to re-run.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { closeDb, db, schema } from "@/db";
import { spotifyGet, getAccessToken, type SpotifyTrack } from "@/lib/spotify";
import { upsertTracks } from "@/lib/ingest/catalog";

type ExportEntry = {
  ts: string;
  ms_played: number;
  spotify_track_uri: string | null;
};

const MIN_MS = 30_000;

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
  const dir = process.argv[2];
  if (!dir) throw new Error("Usage: pnpm import:export <folder with Streaming_History_Audio_*.json>");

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

  const insertable = plays.filter((p) => known.has(p.trackId));
  let inserted = 0;
  for (let i = 0; i < insertable.length; i += 1000) {
    const rows = await db
      .insert(schema.plays)
      .values(insertable.slice(i, i + 1000).map((p) => ({ ...p, source: "export" as const })))
      .onConflictDoNothing()
      .returning({ id: schema.plays.id });
    inserted += rows.length;
  }
  console.log(`Inserted ${inserted} new plays (${insertable.length - inserted} already present, ${plays.length - insertable.length} skipped)`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closeDb);
