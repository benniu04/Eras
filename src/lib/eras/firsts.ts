import { ERA_CONFIG, type EraConfig } from "./config";
import type { EraFeatures } from "./features";
import type { PlayRecord } from "./types";

/** The first play in an era of its top track (falling back to its top artist, then any play). */
export function firstSongOfEra(features: EraFeatures, eraPlays: PlayRecord[]): PlayRecord | null {
  const topTrack = features.topTracks[0]?.id;
  const topArtist = features.topArtists[0]?.id;
  return (
    eraPlays.find((p) => p.trackId === topTrack) ??
    eraPlays.find((p) => topArtist && p.artistIds.includes(topArtist)) ??
    eraPlays[0] ??
    null
  );
}

export type Discovery = { artistId: string; firstPlay: PlayRecord; eraIndex: number };

/**
 * Finds the day you first played each artist who later became a top-3 artist of an era.
 * Artists first heard in the opening weeks of your history are skipped, since that's
 * just where the data starts, not a real discovery. `allPlays` must be sorted by playedAt.
 */
export function findDiscoveries(
  eras: EraFeatures[],
  allPlays: PlayRecord[],
  config: EraConfig = ERA_CONFIG,
): Discovery[] {
  if (allPlays.length === 0) return [];
  const firstPlay = new Map<string, PlayRecord>();
  for (const p of allPlays) {
    for (const a of p.artistIds) if (!firstPlay.has(a)) firstPlay.set(a, p);
  }
  const graceEnd = allPlays[0].playedAt.getTime() + config.discoveryGraceDays * 86_400_000;

  const seen = new Set<string>();
  const out: Discovery[] = [];
  eras.forEach((era, eraIndex) => {
    for (const { id, plays } of era.topArtists.slice(0, 3)) {
      if (seen.has(id) || plays < era.totalPlays * config.discoveryMinShare) continue;
      seen.add(id);
      const fp = firstPlay.get(id);
      if (fp && fp.playedAt.getTime() > graceEnd) out.push({ artistId: id, firstPlay: fp, eraIndex });
    }
  });
  return out;
}
