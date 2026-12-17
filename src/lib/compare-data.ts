import { inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { compareWindows, WINDOW_DAYS, YEAR_DAYS, type ComparePlay, type Comparison } from "./compare";
import { eraTimeZone } from "./eras/rebuild";
import { loadStory, type StoryEra } from "./story";

const DAY_MS = 86_400_000;
const day = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`) / DAY_MS;

/** The era that covers most of [start, end], if any overlaps it. */
function eraFor(eras: StoryEra[], start: string, end: string): StoryEra | null {
  let best: StoryEra | null = null;
  let bestDays = 0;
  for (const e of eras) {
    const overlap = Math.min(day(end), day(e.endDate)) - Math.max(day(start), day(e.startDate)) + 1;
    if (overlap > bestDays) [best, bestDays] = [e, overlap];
  }
  return best;
}

/**
 * Plays from both windows, read straight from `plays` so they include today: `weeks` is only
 * rebuilt nightly. Each range has a day to spare, and compareWindows trims it to local dates.
 */
async function loadPlays(at: Date): Promise<ComparePlay[]> {
  const iso = (daysBack: number) => new Date(at.getTime() - daysBack * DAY_MS).toISOString();
  const { rows } = await db.execute<{
    played_at: Date | string;
    track_id: string;
    track: string;
    album_id: string | null;
    album: string | null;
    image_url: string | null;
    artist_ids: string[];
  }>(sql`
    select p.played_at, t.id as track_id, t.name as track, al.id as album_id, al.name as album, al.image_url,
           coalesce(array_agg(ta.artist_id order by ta.position) filter (where ta.artist_id is not null), '{}') as artist_ids
    from ${schema.plays} p
    join ${schema.tracks} t on t.id = p.track_id
    left join ${schema.albums} al on al.id = t.album_id
    left join ${schema.trackArtists} ta on ta.track_id = t.id
    where p.played_at between ${iso(WINDOW_DAYS + 1)} and ${iso(0)}
       or p.played_at between ${iso(YEAR_DAYS + WINDOW_DAYS + 1)} and ${iso(YEAR_DAYS)}
    group by p.id, t.id, al.id
  `);
  return rows.map((r) => ({
    playedAt: new Date(r.played_at),
    track: { id: r.track_id, name: r.track },
    album: r.album_id ? { id: r.album_id, name: r.album ?? "Unknown album", imageUrl: r.image_url } : null,
    artistIds: r.artist_ids,
  }));
}

export type ComparePage = {
  comparison: Comparison;
  names: Map<string, string>;
  nowEra: StoryEra | null;
  thenEra: StoryEra | null;
  firstPlayAt: string | null;
};

export async function loadComparison(at: Date = new Date()): Promise<ComparePage> {
  const [plays, story] = await Promise.all([loadPlays(at), loadStory()]);
  const comparison = compareWindows(plays, at, eraTimeZone());

  const ids = [...new Set([...Object.keys(comparison.now.artists), ...Object.keys(comparison.then.artists)])];
  const rows = ids.length
    ? await db.select({ id: schema.artists.id, name: schema.artists.name }).from(schema.artists).where(inArray(schema.artists.id, ids))
    : [];

  return {
    comparison,
    names: new Map(rows.map((r) => [r.id, r.name])),
    nowEra: eraFor(story.eras, comparison.now.start, comparison.now.end),
    thenEra: eraFor(story.eras, comparison.then.start, comparison.then.end),
    firstPlayAt: story.firstPlayAt,
  };
}
