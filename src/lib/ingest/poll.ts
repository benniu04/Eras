import { max } from "drizzle-orm";
import { db, schema } from "@/db";
import { spotifyGet, type RecentlyPlayed } from "@/lib/spotify";
import { upsertTracks } from "./catalog";

/**
 * Saves plays since the last saved one. Spotify returns at most 50 recent plays,
 * so this must run often (every 20–30 min) to avoid gaps.
 */
export async function pollRecentlyPlayed(): Promise<{ fetched: number; inserted: number }> {
  const [{ last }] = await db.select({ last: max(schema.plays.playedAt) }).from(schema.plays);
  const params = new URLSearchParams({ limit: "50" });
  if (last) params.set("after", String(last.getTime()));

  const data = await spotifyGet<RecentlyPlayed>(`/me/player/recently-played?${params}`);
  const items = data.items.filter((i) => i.track?.id);
  if (items.length === 0) return { fetched: 0, inserted: 0 };

  await upsertTracks(items.map((i) => i.track));
  const inserted = await db
    .insert(schema.plays)
    .values(items.map((i) => ({ playedAt: new Date(i.played_at), trackId: i.track.id, source: "poll" as const })))
    .onConflictDoNothing()
    .returning({ id: schema.plays.id });

  return { fetched: items.length, inserted: inserted.length };
}
