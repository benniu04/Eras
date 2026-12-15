import type { PlayRecord, WeekSummary } from "./types";
import { localParts, weekStartOf } from "./time";
import { normalize } from "./vectors";

/**
 * Buckets plays into local Monday-start weeks. Each play counts once, split evenly
 * across its credited artists, so polled plays (no ms_played) and exported plays
 * weigh the same.
 */
export function summarizeWeeks(plays: PlayRecord[], timeZone: string): WeekSummary[] {
  const byWeek = new Map<string, PlayRecord[]>();
  for (const p of plays) {
    const key = weekStartOf(p.playedAt, timeZone);
    let list = byWeek.get(key);
    if (!list) byWeek.set(key, (list = []));
    list.push(p);
  }

  return [...byWeek.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, list]) => {
      const artistWeights: Record<string, number> = {};
      const hourHistogram = new Array<number>(24).fill(0);
      const distinctTracks = new Set<string>();
      for (const p of list) {
        const share = p.artistIds.length ? 1 / p.artistIds.length : 0;
        for (const a of p.artistIds) artistWeights[a] = (artistWeights[a] ?? 0) + share;
        hourHistogram[localParts(p.playedAt, timeZone).hour]++;
        distinctTracks.add(p.trackId);
      }
      return {
        weekStart,
        artistShares: normalize(artistWeights),
        totalPlays: list.length,
        hourHistogram,
        replayRatio: list.length / distinctTracks.size,
      };
    });
}
