import { inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { buildEras, type BuildResult } from "./build";
import type { PlayRecord } from "./types";

export function eraTimeZone(): string {
  return process.env.ERAS_TIMEZONE || "UTC";
}

/** Every saved play with its album and credited artists, oldest first. */
export async function loadPlays(): Promise<PlayRecord[]> {
  const result = await db.execute<{
    id: number;
    played_at: Date;
    track_id: string;
    album_id: string | null;
    ms_played: number | null;
    artist_ids: string[] | null;
  }>(sql`
    select p.id, p.played_at, p.track_id, t.album_id, p.ms_played,
           array_agg(ta.artist_id order by ta.position) filter (where ta.artist_id is not null) as artist_ids
    from ${schema.plays} p
    join ${schema.tracks} t on t.id = p.track_id
    left join ${schema.trackArtists} ta on ta.track_id = p.track_id
    group by p.id, t.album_id
    order by p.played_at, p.id
  `);
  return result.rows.map((r) => ({
    id: r.id,
    playedAt: new Date(r.played_at),
    trackId: r.track_id,
    albumId: r.album_id,
    msPlayed: r.ms_played,
    artistIds: r.artist_ids ?? [],
  }));
}

export type RebuildSummary = BuildResult & { totalPlays: number; cachedNarratives: number };

/**
 * Recomputes weeks, eras, and discoveries from all plays and replaces the stored ones
 * in one transaction. Narratives are kept (they live in their own table, keyed by
 * features hash), so eras that didn't change keep their titles. An era whose features
 * changed (its top artists shifted after new plays, say) keeps the title and colors of
 * the era that started on the same day until the nightly run writes new ones.
 */
export async function rebuildEras(now: Date = new Date()): Promise<RebuildSummary> {
  const plays = await loadPlays();
  const built = buildEras(plays, eraTimeZone(), now);

  const hashes = built.eras.map((e) => e.featuresHash);
  const cached = hashes.length
    ? await db.select().from(schema.narratives).where(inArray(schema.narratives.featuresHash, hashes))
    : [];
  const narrativeByHash = new Map(cached.map((n) => [n.featuresHash, n]));
  const previous = await db
    .select({
      startDate: schema.eras.startDate,
      title: schema.eras.title,
      blurb: schema.eras.blurb,
      transition: schema.eras.transition,
      palette: schema.eras.palette,
    })
    .from(schema.eras);
  const previousByStart = new Map(previous.map((p) => [p.startDate, p]));

  await db.transaction(async (tx) => {
    // A poll and the nightly run can rebuild at once. Without this, the second one to write
    // fails on rows the first just inserted. Released when the transaction ends.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('eras.rebuild'))`);
    await tx.delete(schema.discoveries);
    await tx.delete(schema.eras);
    await tx.delete(schema.weeks);

    if (built.weeks.length) {
      await tx.insert(schema.weeks).values(
        built.weeks.map((w) => ({
          weekStart: w.weekStart,
          artistShares: w.artistShares,
          totalPlays: w.totalPlays,
          hourHistogram: w.hourHistogram,
          replayRatio: w.replayRatio,
        })),
      );
    }
    if (built.eras.length === 0) return;

    const inserted = await tx
      .insert(schema.eras)
      .values(
        built.eras.map((e) => {
          const n = narrativeByHash.get(e.featuresHash);
          const prev = previousByStart.get(e.startDate);
          return {
            startDate: e.startDate,
            endDate: e.endDate,
            topArtists: e.topArtists,
            topTracks: e.topTracks,
            features: { ...e.features, ongoing: e.ongoing },
            featuresHash: e.featuresHash,
            firstPlayId: e.firstPlayId,
            title: n?.title ?? prev?.title ?? null,
            blurb: n?.blurb ?? prev?.blurb ?? null,
            transition: n?.transition ?? prev?.transition ?? null,
            palette: prev?.palette ?? null, // paintEras sets the current one after every rebuild
          };
        }),
      )
      .returning({ id: schema.eras.id, startDate: schema.eras.startDate });

    // Start dates are unique per era, so use them (not row order) to map ids back.
    const idByStart = new Map(inserted.map((r) => [r.startDate, r.id]));
    if (built.discoveries.length) {
      await tx.insert(schema.discoveries).values(
        built.discoveries.map((d) => ({
          artistId: d.artistId,
          firstPlayId: d.firstPlayId,
          eraId: idByStart.get(built.eras[d.eraIndex].startDate)!,
        })),
      );
    }
  });

  return { ...built, totalPlays: plays.length, cachedNarratives: narrativeByHash.size };
}
