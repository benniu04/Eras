export const PLAYLIST_MAX_TRACKS = 30;
const DESCRIPTION_MAX = 300;

/** Most played first, ties broken by the song played earliest; at most `max`. */
export function pickTracks(counts: { trackId: string; plays: number; firstPlayedAt: number }[], max = PLAYLIST_MAX_TRACKS): string[] {
  return [...counts]
    .sort((a, b) => b.plays - a.plays || a.firstPlayedAt - b.firstPlayedAt)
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
