import { desc, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { eraTheme, type Theme } from "./color";
import { eraTimeZone } from "./eras/rebuild";
import { buildWeek, WEEK_DAYS, type WeekDay } from "./week";

/** Read straight from `plays`, with days to spare that buildWeek trims to local dates. */
export async function loadWeek(at: Date = new Date()): Promise<{ days: WeekDay[]; theme: Theme }> {
  const from = new Date(at.getTime() - (WEEK_DAYS + 2) * 86_400_000).toISOString();
  const [{ rows }, [latest]] = await Promise.all([
    db.execute<{
      played_at: Date | string;
      source: "export" | "poll";
      ms_played: number | null;
      duration_ms: number | null;
      track_id: string;
      name: string;
      artist: string | null;
      image_url: string | null;
      preview_url: string | null;
    }>(sql`
      select p.played_at, p.source, p.ms_played, t.duration_ms, t.id as track_id, t.name,
             ar.name as artist, al.image_url, t.preview_url
      from ${schema.plays} p
      join ${schema.tracks} t on t.id = p.track_id
      left join ${schema.albums} al on al.id = t.album_id
      left join ${schema.trackArtists} ta on ta.track_id = t.id and ta.position = 0
      left join ${schema.artists} ar on ar.id = ta.artist_id
      where p.played_at between ${from} and ${at.toISOString()}
    `),
    db.select({ palette: schema.eras.palette }).from(schema.eras).orderBy(desc(schema.eras.startDate)).limit(1),
  ]);

  const plays = rows.map((r) => ({
    playedAt: new Date(r.played_at),
    source: r.source,
    msPlayed: r.ms_played,
    durationMs: r.duration_ms,
    trackId: r.track_id,
    name: r.name,
    artist: r.artist,
    imageUrl: r.image_url,
    previewUrl: r.preview_url,
  }));
  return { days: buildWeek(plays, at, eraTimeZone()), theme: eraTheme(latest?.palette) };
}
