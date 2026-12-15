import { addDays } from "./eras/time";
import { cosine, type Vec } from "./eras/vectors";

export type WeekLite = {
  weekStart: string;
  totalPlays: number;
  artistShares: Record<string, number>; // sums to 1
  hourHistogram: number[]; // 24 bins
};

export type WindowSummary = {
  start: string; // Monday of the first week
  end: string; // Sunday of the last week
  plays: number;
  artists: Vec; // plays per artist (split credit)
  hours: number[]; // plays per hour of day
  centerHour: number | null; // circular mean of listening time, 0–24
};

export type Comparison = {
  now: WindowSummary;
  then: WindowSummary;
  similarity: number | null; // cosine of the two artist mixes, 0–1; null if a side is empty
  kept: { id: string; now: number; then: number }[];
  gained: { id: string; plays: number }[];
  lost: { id: string; plays: number }[];
  hourShift: number | null; // hours, positive = later now, in (-12, 12]
};

const WEEKS_PER_YEAR = 52; // 364 days keeps both windows on Mondays

function summarize(weeks: WeekLite[], start: string, end: string): WindowSummary {
  const artists: Vec = {};
  const hours = new Array<number>(24).fill(0);
  let plays = 0;
  for (const w of weeks) {
    if (w.weekStart < start || w.weekStart > end) continue;
    plays += w.totalPlays;
    for (const [id, share] of Object.entries(w.artistShares)) artists[id] = (artists[id] ?? 0) + share * w.totalPlays;
    w.hourHistogram.forEach((n, h) => (hours[h] += n));
  }
  return { start, end, plays, artists, hours, centerHour: circularMeanHour(hours) };
}

/** The "average" hour on a 24-hour clock, so 11 pm and 1 am average to midnight, not noon. */
export function circularMeanHour(hours: number[]): number | null {
  let x = 0;
  let y = 0;
  hours.forEach((n, h) => {
    const a = (h / 24) * 2 * Math.PI;
    x += n * Math.cos(a);
    y += n * Math.sin(a);
  });
  if (Math.hypot(x, y) < 1e-9) return null;
  return (((Math.atan2(y, x) / (2 * Math.PI)) * 24) + 24) % 24;
}

const top = (v: Vec, n: number) =>
  Object.entries(v)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n);

/**
 * Compares the `span` weeks ending with `currentWeek` against the same weeks a year
 * earlier. Artists are drawn from each side's top `topN`.
 */
export function compareWindows(weeks: WeekLite[], currentWeek: string, span = 8, topN = 15): Comparison {
  const nowStart = addDays(currentWeek, -7 * (span - 1));
  const now = summarize(weeks, nowStart, addDays(currentWeek, 6));
  const then = summarize(weeks, addDays(nowStart, -7 * WEEKS_PER_YEAR), addDays(currentWeek, 6 - 7 * WEEKS_PER_YEAR));

  const bothSides = now.plays > 0 && then.plays > 0;
  const topNow = top(now.artists, topN);
  const topThen = top(then.artists, topN);

  let hourShift: number | null = null;
  if (bothSides && now.centerHour != null && then.centerHour != null) {
    hourShift = ((now.centerHour - then.centerHour + 36) % 24) - 12;
    if (hourShift === -12) hourShift = 12;
  }

  return {
    now,
    then,
    similarity: bothSides ? cosine(now.artists, then.artists) : null,
    kept: bothSides
      ? topNow.filter(([id]) => (then.artists[id] ?? 0) > 0).map(([id, p]) => ({ id, now: p, then: then.artists[id] }))
      : [],
    gained: bothSides ? topNow.filter(([id]) => !(then.artists[id] > 0)).map(([id, plays]) => ({ id, plays })) : [],
    lost: bothSides ? topThen.filter(([id]) => !(now.artists[id] > 0)).map(([id, plays]) => ({ id, plays })) : [],
    hourShift,
  };
}

/** 0 → "midnight", 13 → "1 pm". */
export function hourLabel(h: number): string {
  const r = ((Math.round(h) % 24) + 24) % 24;
  if (r === 0) return "midnight";
  if (r === 12) return "noon";
  return r < 12 ? `${r} am` : `${r - 12} pm`;
}

/** A sentence about how your listening time moved. */
export function describeShift(shift: number | null, nowCenter: number | null): string | null {
  if (shift == null || nowCenter == null) return null;
  const n = Math.round(Math.abs(shift));
  if (n < 1) return `You listen around the same time of day, centered near ${hourLabel(nowCenter)}.`;
  return `You listen about ${n} ${n === 1 ? "hour" : "hours"} ${shift > 0 ? "later" : "earlier"} now, centered near ${hourLabel(nowCenter)}.`;
}
