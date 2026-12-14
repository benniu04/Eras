import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { SpotifyTrack } from "@/lib/spotify";

/** Upserts albums, artists, tracks, and track-artist links for a batch of Spotify tracks. */
export async function upsertTracks(tracks: SpotifyTrack[]): Promise<void> {
  const unique = [...new Map(tracks.filter((t) => t?.id).map((t) => [t.id, t])).values()];
  if (unique.length === 0) return;

  const albums = [...new Map(unique.map((t) => [t.album.id, t.album])).values()];
  await db
    .insert(schema.albums)
    .values(albums.map((a) => ({ id: a.id, name: a.name, imageUrl: a.images[0]?.url ?? null })))
    .onConflictDoUpdate({
      target: schema.albums.id,
      set: { name: sql`excluded.name`, imageUrl: sql`excluded.image_url` },
    });

  const artists = [...new Map(unique.flatMap((t) => t.artists).map((a) => [a.id, a])).values()];
  await db
    .insert(schema.artists)
    .values(artists.map((a) => ({ id: a.id, name: a.name })))
    .onConflictDoUpdate({ target: schema.artists.id, set: { name: sql`excluded.name` } });

  await db
    .insert(schema.tracks)
    .values(
      unique.map((t) => ({
        id: t.id,
        name: t.name,
        albumId: t.album.id,
        durationMs: t.duration_ms,
        previewUrl: t.preview_url,
      })),
    )
    .onConflictDoUpdate({
      target: schema.tracks.id,
      set: { name: sql`excluded.name`, previewUrl: sql`excluded.preview_url` },
    });

  await db
    .insert(schema.trackArtists)
    .values(unique.flatMap((t) => t.artists.map((a, i) => ({ trackId: t.id, artistId: a.id, position: i }))))
    .onConflictDoNothing();
}
