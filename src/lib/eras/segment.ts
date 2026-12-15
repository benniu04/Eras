import { ERA_CONFIG, type EraConfig } from "./config";
import type { EraSegment, WeekSummary } from "./types";
import { add, cosine, normalize, scale, type Vec } from "./vectors";

function eraVector(weeks: WeekSummary[]): Vec {
  return normalize(weeks.reduce<Vec>((acc, w) => add(acc, w.artistShares), {}));
}

/**
 * Splits weeks (sorted, non-empty weeks only) into eras.
 *
 * Keeps a decaying centroid of the current era's artist mix. A week "breaks" from the
 * era when its mix, smoothed with the next week, has low cosine similarity to the
 * centroid. `confirmWeeks` breaks in a row start a new era at the first break. Short
 * eras are then merged into their most similar neighbor.
 */
export function segmentEras(weeks: WeekSummary[], config: EraConfig = ERA_CONFIG): EraSegment[] {
  if (weeks.length === 0) return [];

  const eras: WeekSummary[][] = [];
  let current: WeekSummary[] = [weeks[0]];
  let centroid: Vec = weeks[0].artistShares;
  let pending: WeekSummary[] = [];

  const absorb = (w: WeekSummary) => {
    current.push(w);
    centroid = add(scale(centroid, config.centroidDecay), w.artistShares);
  };

  for (let i = 1; i < weeks.length; i++) {
    const w = weeks[i];
    const next = weeks[i + 1];
    const smoothed = next ? normalize(add(w.artistShares, next.artistShares)) : w.artistShares;
    const sim = cosine(smoothed, centroid);

    if (sim < config.splitThreshold) {
      pending.push(w);
      if (pending.length >= config.confirmWeeks) {
        eras.push(current);
        current = [];
        centroid = {};
        for (const p of pending) absorb(p);
        pending = [];
      }
    } else {
      for (const p of pending) absorb(p);
      pending = [];
      absorb(w);
    }
  }
  for (const p of pending) current.push(p);
  eras.push(current);

  return mergeShortEras(eras, config.minEraWeeks).map((weeks) => ({ weeks }));
}

function mergeShortEras(eras: WeekSummary[][], minWeeks: number): WeekSummary[][] {
  const out = eras.map((e) => [...e]);
  while (out.length > 1) {
    // Merge the shortest too-short era first.
    let idx = -1;
    for (let i = 0; i < out.length; i++) {
      if (out[i].length < minWeeks && (idx === -1 || out[i].length < out[idx].length)) idx = i;
    }
    if (idx === -1) break;

    const self = eraVector(out[idx]);
    const prevSim = idx > 0 ? cosine(self, eraVector(out[idx - 1])) : -1;
    const nextSim = idx < out.length - 1 ? cosine(self, eraVector(out[idx + 1])) : -1;
    if (prevSim >= nextSim) {
      out[idx - 1].push(...out[idx]);
    } else {
      out[idx + 1].unshift(...out[idx]);
    }
    out.splice(idx, 1);
  }
  return out;
}
