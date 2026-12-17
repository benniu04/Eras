import { asc, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { eraTheme, type Theme } from "./color";
import { eraTimeZone } from "./eras/rebuild";
import { eraDateLabel, splitTitle } from "./eras/narrative";
import { loadPlaylistContents } from "./playlist-data";

export type StoryEra = {
  id: number;
  startDate: string;
  endDate: string;
  ongoing: boolean;
  dateLabel: string; // "Sept–Nov 2026"
  phrase: string; // the title without its date part
  blurb: string | null;
  transition: string | null;
  theme: Theme;
  totalPlays: number;
  weeks: { weekStart: string; plays: number }[];
  artists: { id: string; name: string; plays: number }[];
  tracks: { id: string; name: string; artist: string | null; plays: number }[];
  covers: { id: string; name: string; imageUrl: string }[]; // up to 9, most played first
  firstSong: {
    trackId: string;
    name: string;
    artist: string | null;
    playedAt: string; // ISO
    imageUrl: string | null;
    previewUrl: string | null;
  } | null;
  discoveries: { artistName: string; playedAt: string; ledToEraId: number; ledToLabel: string }[];
  sharedWithNext: string[]; // artist names in this era's and the next era's top lists
  playlist: { url: string; stale: boolean } | null; // saved Spotify playlist; stale if its songs, name or description changed since
};

export type Story = { eras: StoryEra[]; totalPlays: number; firstPlayAt: string | null; maxWeekPlays: number };

/** Everything the timeline page shows, in one round of queries. */
export async function loadStory(): Promise<Story> {
  const tz = eraTimeZone();
  const rows = await db.select().from(schema.eras).orderBy(asc(schema.eras.startDate));

  const [totals, weekRows] = await Promise.all([
    db.execute<{ n: number; first: Date | null }>(sql`select count(*)::int as n, min(played_at) as first from ${schema.plays}`),
    db.select({ weekStart: schema.weeks.weekStart, plays: schema.weeks.totalPlays }).from(schema.weeks).orderBy(asc(schema.weeks.weekStart)),
  ]);
  const totalPlays = totals.rows[0]?.n ?? 0;
  const firstPlayAt = totals.rows[0]?.first ? new Date(totals.rows[0].first).toISOString() : null;
  if (rows.length === 0) return { eras: [], totalPlays, firstPlayAt, maxWeekPlays: 0 };

  const artistIds = [...new Set(rows.flatMap((r) => r.topArtists.map((a) => a.id)))];
  const trackIds = [...new Set(rows.flatMap((r) => r.topTracks.slice(0, 5).map((t) => t.id)))];
  const firstPlayIds = rows.map((r) => r.firstPlayId).filter((x): x is number => x != null);

  const [artists, tracks, covers, firsts, discoveries, playlists] = await Promise.all([
    db.select({ id: schema.artists.id, name: schema.artists.name }).from(schema.artists).where(inArray(schema.artists.id, artistIds)),
    trackIds.length
      ? db
          .select({ id: schema.tracks.id, name: schema.tracks.name, artist: schema.artists.name })
          .from(schema.tracks)
          .leftJoin(schema.trackArtists, sql`${schema.trackArtists.trackId} = ${schema.tracks.id} and ${schema.trackArtists.position} = 0`)
          .leftJoin(schema.artists, sql`${schema.artists.id} = ${schema.trackArtists.artistId}`)
          .where(inArray(schema.tracks.id, trackIds))
      : [],
    // The nine most-played albums of each era, for its cover mosaic.
    db.execute<{ era_id: number; id: string; name: string; image_url: string }>(sql`
      select era_id, id, name, image_url from (
        select e.id as era_id, a.id, a.name, a.image_url,
               row_number() over (partition by e.id order by count(*) desc, a.id) as rank
        from ${schema.eras} e
        join ${schema.plays} p
          on (p.played_at at time zone ${tz})::date between e.start_date::date and e.end_date::date
        join ${schema.tracks} t on t.id = p.track_id
        join ${schema.albums} a on a.id = t.album_id
        where a.image_url is not null
        group by e.id, a.id
      ) ranked
      where rank <= 9
      order by era_id, rank
    `),
    firstPlayIds.length
      ? db.execute<{ play_id: number; played_at: Date; track_id: string; name: string; preview_url: string | null; image_url: string | null; artist: string | null }>(sql`
          select p.id as play_id, p.played_at, t.id as track_id, t.name, t.preview_url, al.image_url, ar.name as artist
          from ${schema.plays} p
          join ${schema.tracks} t on t.id = p.track_id
          left join ${schema.albums} al on al.id = t.album_id
          left join ${schema.trackArtists} ta on ta.track_id = t.id and ta.position = 0
          left join ${schema.artists} ar on ar.id = ta.artist_id
          where p.id in ${firstPlayIds}
        `)
      : { rows: [] },
    db.execute<{ artist_name: string; played_at: Date; local_date: string; era_id: number }>(sql`
      select ar.name as artist_name, p.played_at, ((p.played_at at time zone ${tz})::date)::text as local_date, d.era_id
      from ${schema.discoveries} d
      join ${schema.plays} p on p.id = d.first_play_id
      join ${schema.artists} ar on ar.id = d.artist_id
      order by p.played_at
    `),
    db
      .select({ startDate: schema.eraPlaylists.startDate, contentHash: schema.eraPlaylists.contentHash, url: schema.eraPlaylists.url })
      .from(schema.eraPlaylists)
      .where(inArray(schema.eraPlaylists.startDate, rows.map((r) => r.startDate))),
  ]);

  const artistName = new Map(artists.map((a) => [a.id, a.name]));
  const trackById = new Map(tracks.map((t) => [t.id, t]));
  const playlistByStart = new Map(playlists.map((p) => [p.startDate, p]));
  const playlistNow = await loadPlaylistContents(rows.filter((r) => playlistByStart.has(r.startDate)));
  const firstById = new Map(firsts.rows.map((f) => [f.play_id, f]));
  const coversByEra = new Map<number, StoryEra["covers"]>();
  for (const c of covers.rows) {
    const list = coversByEra.get(c.era_id) ?? [];
    list.push({ id: c.id, name: c.name, imageUrl: c.image_url });
    coversByEra.set(c.era_id, list);
  }

  const labelById = new Map(rows.map((r) => [r.id, eraDateLabel(r.startDate, r.endDate)]));
  const eras = rows.map((r, i): StoryEra => {
    const f = r.features as { ongoing?: boolean; totalPlays?: number };
    const named = r.topArtists.map((a) => ({ id: a.id, name: artistName.get(a.id) ?? "Unknown artist", plays: a.plays }));
    const nextIds = new Set(rows[i + 1]?.topArtists.map((a) => a.id) ?? []);
    const first = r.firstPlayId != null ? firstById.get(r.firstPlayId) : undefined;
    return {
      id: r.id,
      startDate: r.startDate,
      endDate: r.endDate,
      ongoing: !!f.ongoing,
      dateLabel: labelById.get(r.id)!,
      phrase: splitTitle(r.title, named[0]?.name ?? "Untitled").phrase,
      blurb: r.blurb,
      transition: r.transition,
      theme: eraTheme(r.palette),
      totalPlays: f.totalPlays ?? 0,
      weeks: weekRows.filter((w) => w.weekStart >= r.startDate && w.weekStart <= r.endDate),
      artists: named.slice(0, 5),
      tracks: r.topTracks.slice(0, 5).map((t) => ({
        id: t.id,
        name: trackById.get(t.id)?.name ?? "Unknown song",
        artist: trackById.get(t.id)?.artist ?? null,
        plays: t.plays,
      })),
      covers: coversByEra.get(r.id) ?? [],
      firstSong: first
        ? {
            trackId: first.track_id,
            name: first.name,
            artist: first.artist,
            playedAt: new Date(first.played_at).toISOString(),
            imageUrl: first.image_url,
            previewUrl: first.preview_url,
          }
        : null,
      discoveries: discoveries.rows
        .filter((d) => d.local_date >= r.startDate && d.local_date <= r.endDate)
        .map((d) => ({
          artistName: d.artist_name,
          playedAt: new Date(d.played_at).toISOString(),
          ledToEraId: d.era_id,
          ledToLabel: labelById.get(d.era_id) ?? "",
        })),
      sharedWithNext: named.filter((a) => nextIds.has(a.id)).map((a) => a.name),
      playlist: (() => {
        const p = playlistByStart.get(r.startDate);
        return p ? { url: p.url, stale: p.contentHash !== playlistNow.get(r.id)?.hash } : null;
      })(),
    };
  });

  return { eras, totalPlays, firstPlayAt, maxWeekPlays: Math.max(0, ...weekRows.map((w) => w.plays)) };
}
