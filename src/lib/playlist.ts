import { createHash } from "node:crypto";
import { eraDateLabel, splitTitle } from "./eras/narrative";

export const PLAYLIST_MAX_TRACKS = 30;
const DESCRIPTION_MAX = 300;

export type TrackCount = { trackId: string; plays: number; firstPlayedAt: number };

/** Most played first, ties broken by the song played earliest, then by id so the order is stable; at most `max`. */
export function pickTracks(counts: TrackCount[], max = PLAYLIST_MAX_TRACKS): string[] {
  return [...counts]
    .sort((a, b) => b.plays - a.plays || a.firstPlayedAt - b.firstPlayedAt || a.trackId.localeCompare(b.trackId))
    .slice(0, max)
    .map((c) => c.trackId);
}

/** "Sept–Nov 2026. <blurb>", cut at a word to fit Spotify's description field. */
export function playlistDescription(dateLabel: string, blurb: string | null, max = DESCRIPTION_MAX): string {
  const full = blurb ? `${dateLabel}. ${blurb}` : `${dateLabel}. Made with Eras.`;
  if (full.length <= max) return full;
  const cut = full.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s.,;:–-]+$/, "")}…`;
}

export type PlaylistContent = { name: string; description: string; trackIds: string[]; hash: string };

/**
 * Everything written to Spotify for an era, and a hash of it. A saved playlist is out of date
 * exactly when this hash changes. The era's featuresHash won't do: it covers only the top 5 songs.
 */
export function playlistContent(
  era: { startDate: string; endDate: string; title: string | null; blurb: string | null },
  counts: TrackCount[],
): PlaylistContent {
  const content = {
    name: `${splitTitle(era.title, "Untitled").phrase} · Eras`,
    description: playlistDescription(eraDateLabel(era.startDate, era.endDate), era.blurb),
    trackIds: pickTracks(counts),
  };
  return { ...content, hash: createHash("sha256").update(JSON.stringify(content)).digest("hex").slice(0, 32) };
}
