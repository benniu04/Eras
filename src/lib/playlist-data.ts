import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { eraTimeZone } from "./eras/rebuild";
import { PLAYLIST_MAX_TRACKS, playlistContent, type PlaylistContent, type TrackCount } from "./playlist";
import { spotifyPost, spotifyPut } from "./spotify";

export type EraPlaylist = { url: string };
type EraRow = typeof schema.eras.$inferSelect;

/** What each era's playlist should hold right now, by era id. Saving and the stale check both use this. */
export async function loadPlaylistContents(eras: EraRow[]): Promise<Map<number, PlaylistContent>> {
  if (eras.length === 0) return new Map();
  const tz = eraTimeZone();
  // Compares played_at itself, not its local date, so each era is an index range scan. rank() keeps
  // ties at the cutoff, leaving the final order to pickTracks.
  const result = await db.execute<{ era_id: number; track_id: string; plays: number; first: Date }>(sql`
    select era_id, track_id, plays, first from (
      select c.*, rank() over (partition by era_id order by plays desc, first) as rank
      from (
        select e.id as era_id, p.track_id, count(*)::int as plays, min(p.played_at) as first
        from ${schema.eras} e
        join ${schema.plays} p
          on p.played_at >= (e.start_date::date::timestamp at time zone ${tz})
          and p.played_at < ((e.end_date::date + 1)::timestamp at time zone ${tz})
        where e.id in ${eras.map((e) => e.id)}
        group by e.id, p.track_id
      ) c
    ) ranked
    where rank <= ${PLAYLIST_MAX_TRACKS}
  `);
  const countsByEra = new Map<number, TrackCount[]>(eras.map((e) => [e.id, []]));
  for (const r of result.rows) {
    countsByEra.get(r.era_id)?.push({ trackId: r.track_id, plays: r.plays, firstPlayedAt: new Date(r.first).getTime() });
  }
  return new Map(eras.map((e) => [e.id, playlistContent(e, countsByEra.get(e.id)!)]));
}

/**
 * Saves the era as a private Spotify playlist, or brings its existing playlist up to date:
 * same playlist and link, with the songs, name and description replaced. Null if the era
 * doesn't exist.
 */
export async function saveEraPlaylist(startDate: string): Promise<EraPlaylist | null> {
  const [era] = await db.select().from(schema.eras).where(eq(schema.eras.startDate, startDate));
  if (!era) return null;

  const [saved] = await db.select().from(schema.eraPlaylists).where(eq(schema.eraPlaylists.startDate, era.startDate));
  const { name, description, trackIds, hash } = (await loadPlaylistContents([era])).get(era.id)!;
  if (saved?.contentHash === hash) return { url: saved.url }; // already current
  if (trackIds.length === 0) throw new Error("This era has no songs to save.");

  const details = { name, description };
  const uris = trackIds.map((id) => `spotify:track:${id}`);

  let playlistId: string;
  let url: string;
  if (saved) {
    // PUT replaces every item, so the playlist ends up exactly the era's current songs.
    await spotifyPut(`/playlists/${saved.playlistId}`, details);
    await spotifyPut(`/playlists/${saved.playlistId}/items`, { uris });
    ({ playlistId, url } = saved);
  } else {
    const created = await spotifyPost<{ id: string; external_urls: { spotify: string } }>("/me/playlists", {
      ...details,
      public: false,
    });
    await spotifyPost(`/playlists/${created.id}/items`, { uris });
    playlistId = created.id;
    url = created.external_urls.spotify;
  }

  await db
    .insert(schema.eraPlaylists)
    .values({ startDate: era.startDate, playlistId, url, contentHash: hash })
    .onConflictDoUpdate({
      target: schema.eraPlaylists.startDate,
      set: { playlistId, url, contentHash: hash, updatedAt: new Date() },
    });
  return { url };
}
