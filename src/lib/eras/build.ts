import { ERA_CONFIG, type EraConfig } from "./config";
import { computeEraFeatures, featuresHash, type EraFeatures } from "./features";
import { findDiscoveries, firstSongOfEra } from "./firsts";
import { segmentEras } from "./segment";
import { addDays, weekStartOf } from "./time";
import type { PlayRecord, WeekSummary } from "./types";
import { summarizeWeeks } from "./weeks";

/** What gets stored for an era. Narrative text is filled in separately. */
export type BuiltEra = {
  startDate: string;
  endDate: string;
  ongoing: boolean; // the era includes the current week
  topArtists: { id: string; plays: number }[];
  topTracks: { id: string; plays: number }[];
  features: Omit<EraFeatures, "artistVector" | "topArtists" | "topTracks">;
  featuresHash: string;
  firstPlayId: number | null;
};

export type BuiltDiscovery = { artistId: string; firstPlayId: number; eraIndex: number };

export type BuildResult = { weeks: WeekSummary[]; eras: BuiltEra[]; discoveries: BuiltDiscovery[] };

/**
 * Turns every saved play into weeks, eras, and discoveries. Pure: no database access.
 * `plays` must be sorted by playedAt.
 */
export function buildEras(
  plays: PlayRecord[],
  timeZone: string,
  now: Date = new Date(),
  config: EraConfig = ERA_CONFIG,
): BuildResult {
  const weeks = summarizeWeeks(plays, timeZone);
  const computed = computeEraFeatures(segmentEras(weeks, config), plays, timeZone, config);
  const currentWeek = weekStartOf(now, timeZone);

  const eras = computed.map(({ features, plays: eraPlays }, i): BuiltEra => {
    const { topArtists, topTracks, ...rest } = features;
    // The full artist vector can hold hundreds of artists; it isn't worth storing.
    delete (rest as Partial<EraFeatures>).artistVector;
    // The latest era is still going if it has plays this week or last week, so a few
    // quiet days don't end it.
    const ongoing = i === computed.length - 1 && features.endDate >= addDays(currentWeek, -7);
    return {
      startDate: features.startDate,
      endDate: features.endDate,
      ongoing,
      topArtists,
      topTracks,
      features: rest,
      featuresHash: featuresHash(features, {
        prevTop: computed[i - 1]?.features.topArtists.slice(0, 3).map((a) => a.id),
        nextTop: computed[i + 1]?.features.topArtists.slice(0, 3).map((a) => a.id),
        ongoing,
      }),
      firstPlayId: firstSongOfEra(features, eraPlays)?.id ?? null,
    };
  });

  const discoveries = findDiscoveries(
    computed.map((c) => c.features),
    plays,
    config,
  ).map((d) => ({ artistId: d.artistId, firstPlayId: d.firstPlay.id, eraIndex: d.eraIndex }));

  return { weeks, eras, discoveries };
}
