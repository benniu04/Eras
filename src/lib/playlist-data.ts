import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { eraTimeZone } from "./eras/rebuild";
import { eraDateLabel, splitTitle } from "./eras/narrative";
import { pickTracks, playlistDescription } from "./playlist";
import { spotifyPost, spotifyPut } from "./spotify";

export type EraPlaylist = { url: string };

/**
 * Saves the era as a private Spotify playlist, or brings its existing playlist up to date:
 * same playlist and link, with the songs, name and description replaced. Null if the era
 * doesn't exist.
 */
export async function saveEraPlaylist(eraId: number): Promise<EraPlaylist | null> {
  const [era] = await db.select().from(schema.eras).where(eq(schema.eras.id, eraId));
  if (!era) return null;

  const [saved] = await db.select().from(schema.eraPlaylists).where(eq(schema.eraPlaylists.startDate, era.startDate));
  if (saved?.featuresHash === era.featuresHash) return { url: saved.url }; // already current

  const tz = eraTimeZone();
  const counts = await db.execute<{ track_id: string; plays: number; first: Date }>(sql`
    select track_id, count(*)::int as plays, min(played_at) as first
    from ${schema.plays}
    where (played_at at time zone ${tz})::date between ${era.startDate}::date and ${era.endDate}::date
    group by track_id
  `);
  const trackIds = pickTracks(
    counts.rows.map((r) => ({ trackId: r.track_id, plays: r.plays, firstPlayedAt: new Date(r.first).getTime() })),
  );
  if (trackIds.length === 0) throw new Error("This era has no songs to save.");

  const details = {
    name: `${splitTitle(era.title, "Untitled").phrase} · Eras`,
    description: playlistDescription(eraDateLabel(era.startDate, era.endDate), era.blurb),
  };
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
    .values({ startDate: era.startDate, playlistId, url, featuresHash: era.featuresHash })
    .onConflictDoUpdate({
      target: schema.eraPlaylists.startDate,
      set: { playlistId, url, featuresHash: era.featuresHash, updatedAt: new Date() },
    });
  return { url };
}
