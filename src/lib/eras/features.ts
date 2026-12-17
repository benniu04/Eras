import { createHash } from "node:crypto";
import { ERA_CONFIG, type EraConfig } from "./config";
import type { EraSegment, PlayRecord } from "./types";
import { addDays, localParts, weekStartOf } from "./time";
import { cosine, normalize, type Vec } from "./vectors";

export type ListeningWindow = "late night" | "morning" | "afternoon" | "evening" | "all day";

export type EraFeatures = {
  startDate: string; // YYYY-MM-DD (Monday of first week)
  endDate: string; // YYYY-MM-DD (Sunday of last week)
  weeks: number;
  totalPlays: number;
  topArtists: { id: string; plays: number }[];
  topTracks: { id: string; plays: number }[];
  topAlbum: { id: string; share: number } | null;
  oneAlbumEra: boolean;
  listeningWindow: ListeningWindow;
  hourHistogram: number[];
  replayRatio: number; // plays per distinct track
  newArtistShare: number | null; // share of plays by artists never heard before this era; null if history is too short to know
  similarityToPrevious: number | null;
  artistVector: Vec;
};

const WINDOWS: [ListeningWindow, number[]][] = [
  ["late night", [22, 23, 0, 1, 2, 3, 4]],
  ["morning", [5, 6, 7, 8, 9, 10]],
  ["afternoon", [11, 12, 13, 14, 15, 16]],
  ["evening", [17, 18, 19, 20, 21]],
];

function dominantWindow(hist: number[]): ListeningWindow {
  const total = hist.reduce((s, v) => s + v, 0) || 1;
  let best: [ListeningWindow, number] = ["all day", 0];
  for (const [name, hours] of WINDOWS) {
    // Compare share per hour so windows of different sizes are fair.
    const perHour = hours.reduce((s, h) => s + hist[h], 0) / total / hours.length;
    if (perHour > best[1]) best = [name, perHour];
  }
  // Only call it a window if it's clearly above an even spread (1/24 per hour).
  return best[1] > 1.4 / 24 ? best[0] : "all day";
}

function topN(counts: Map<string, number>, n: number) {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([id, plays]) => ({ id, plays: Math.round(plays * 100) / 100 }));
}

/**
 * Computes features for each era from the plays inside it. `allPlays` must be sorted by
 * playedAt so "new artist" can be judged against everything heard before.
 */
export function computeEraFeatures(
  segments: EraSegment[],
  allPlays: PlayRecord[],
  timeZone: string,
  config: EraConfig = ERA_CONFIG,
): { features: EraFeatures; plays: PlayRecord[] }[] {
  const eraOfWeek = new Map<string, number>();
  segments.forEach((s, i) => s.weeks.forEach((w) => eraOfWeek.set(w.weekStart, i)));
  const playsByEra: PlayRecord[][] = segments.map(() => []);
  for (const p of allPlays) {
    const idx = eraOfWeek.get(weekStartOf(p.playedAt, timeZone));
    if (idx !== undefined) playsByEra[idx].push(p);
  }

  // Everyone looks new where the saved history starts, so eras that start there can't judge it.
  const judgeNewFrom = allPlays.length
    ? addDays(localParts(allPlays[0].playedAt, timeZone).ymd, config.discoveryGraceDays)
    : "";
  const heardArtists = new Set<string>();
  let prevVector: Vec | null = null;

  return segments.map((seg, i) => {
    const plays = playsByEra[i];
    const artistCounts = new Map<string, number>();
    const trackCounts = new Map<string, number>();
    const albumCounts = new Map<string, number>();
    const hist = new Array<number>(24).fill(0);
    let newArtistPlays = 0;
    const newThisEra = new Set<string>();

    for (const p of plays) {
      const share = p.artistIds.length ? 1 / p.artistIds.length : 0;
      for (const a of p.artistIds) artistCounts.set(a, (artistCounts.get(a) ?? 0) + share);
      trackCounts.set(p.trackId, (trackCounts.get(p.trackId) ?? 0) + 1);
      if (p.albumId) albumCounts.set(p.albumId, (albumCounts.get(p.albumId) ?? 0) + 1);
      hist[localParts(p.playedAt, timeZone).hour]++;
      const primary = p.artistIds[0];
      if (primary && (!heardArtists.has(primary) || newThisEra.has(primary))) {
        newArtistPlays++;
        newThisEra.add(primary);
      }
    }
    for (const a of newThisEra) heardArtists.add(a);

    const [topAlbumEntry] = topN(albumCounts, 1);
    const topAlbum = topAlbumEntry && plays.length ? { id: topAlbumEntry.id, share: topAlbumEntry.plays / plays.length } : null;
    const artistVector = normalize(Object.fromEntries(artistCounts));

    const features: EraFeatures = {
      startDate: seg.weeks[0].weekStart,
      endDate: addDays(seg.weeks[seg.weeks.length - 1].weekStart, 6),
      weeks: seg.weeks.length,
      totalPlays: plays.length,
      topArtists: topN(artistCounts, 5),
      topTracks: topN(trackCounts, 10),
      topAlbum,
      oneAlbumEra: !!topAlbum && topAlbum.share > config.oneAlbumShare,
      listeningWindow: dominantWindow(hist),
      hourHistogram: hist,
      replayRatio: plays.length ? plays.length / trackCounts.size : 0,
      newArtistShare: seg.weeks[0].weekStart < judgeNewFrom || !plays.length ? null : newArtistPlays / plays.length,
      similarityToPrevious: prevVector ? cosine(prevVector, artistVector) : null,
      artistVector,
    };
    prevVector = artistVector;
    return { features, plays };
  });
}

/** Stable hash of what the narrative depends on, so unchanged eras reuse cached text. */
export function featuresHash(
  f: EraFeatures,
  context: { prevTop?: string[]; nextTop?: string[]; ongoing?: boolean },
): string {
  const key = {
    s: f.startDate,
    e: f.endDate,
    a: f.topArtists.map((a) => a.id),
    t: f.topTracks.slice(0, 5).map((t) => t.id),
    w: f.listeningWindow,
    o: f.oneAlbumEra ? f.topAlbum?.id : null,
    r: Math.round(f.replayRatio * 2) / 2,
    n: f.newArtistShare === null ? null : Math.round(f.newArtistShare * 10) / 10,
    ...context,
  };
  return createHash("sha256").update(JSON.stringify(key)).digest("hex").slice(0, 32);
}
