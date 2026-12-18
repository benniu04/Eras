import { addDays, localParts } from "./eras/time";
import type { Vec } from "./eras/vectors";

export type ComparePlay = {
  playedAt: Date;
  track: { id: string; name: string };
  album: { id: string; name: string; imageUrl: string | null } | null;
  artistIds: string[]; // in credit order
};

export type SongTotal = { id: string; name: string; artistId: string | null; plays: number };
export type AlbumTotal = { id: string; name: string; imageUrl: string | null; plays: number };

export type WindowSummary = {
  start: string; // first local date
  end: string; // last local date
  plays: number;
  artists: Vec; // plays per artist (split credit)
  songs: SongTotal[]; // most played first; a single and its album cut count as one song
  albums: AlbumTotal[]; // most played first
  hours: number[]; // plays per hour of day
  days: { ymd: string; hours: number[] }[]; // every date in the window, oldest first, with its plays per hour
  centerHour: number | null; // circular mean of listening time, 0–24; null without a clear center
};

export type Comparison = {
  now: WindowSummary;
  then: WindowSummary;
  overlap: number | null; // share of listening in common, 0–1; null if a side is empty
  kept: { id: string; now: number; then: number }[];
  gained: { id: string; plays: number }[];
  lost: { id: string; plays: number }[];
  hourShift: number | null; // hours, positive = later now, in (-12, 12]
};

export const WINDOW_DAYS = 56;
export const YEAR_DAYS = 364; // 52 weeks, so both windows end on the same weekday
/** Fewer plays than this can't show when someone usually listens. */
const MIN_PLAYS_FOR_HOURS = 30;
/** How bunched plays must be around one time of day (0 = evenly spread, 1 = all in one hour). */
const MIN_HOUR_FOCUS = 0.2;

function hourVector(hours: number[]): { x: number; y: number } {
  let x = 0;
  let y = 0;
  hours.forEach((n, h) => {
    const a = (h / 24) * 2 * Math.PI;
    x += n * Math.cos(a);
    y += n * Math.sin(a);
  });
  return { x, y };
}

/** The "average" hour on a 24-hour clock, so 11 pm and 1 am average to midnight, not noon. */
export function circularMeanHour(hours: number[]): number | null {
  const { x, y } = hourVector(hours);
  if (Math.hypot(x, y) < 1e-9) return null;
  return (((Math.atan2(y, x) / (2 * Math.PI)) * 24) + 24) % 24;
}

/** The average hour, but only when there are enough plays, bunched enough, for it to mean something. */
function usualHour(hours: number[], plays: number): number | null {
  if (plays < MIN_PLAYS_FOR_HOURS) return null;
  const { x, y } = hourVector(hours);
  return Math.hypot(x, y) / plays >= MIN_HOUR_FOCUS ? circularMeanHour(hours) : null;
}

function summarize(plays: ComparePlay[], start: string, end: string, until: Date, timeZone: string): WindowSummary {
  const artists: Vec = {};
  const songs = new Map<string, SongTotal>();
  const albums = new Map<string, AlbumTotal>();
  const hours = new Array<number>(24).fill(0);
  const byDay = new Map<string, number[]>();
  let count = 0;

  for (const p of plays) {
    if (p.playedAt > until) continue;
    const { ymd, hour } = localParts(p.playedAt, timeZone);
    if (ymd < start || ymd > end) continue;
    count++;
    hours[hour]++;
    let day = byDay.get(ymd);
    if (!day) byDay.set(ymd, (day = new Array<number>(24).fill(0)));
    day[hour]++;
    for (const id of p.artistIds) artists[id] = (artists[id] ?? 0) + 1 / p.artistIds.length;

    const artistId = p.artistIds[0] ?? null;
    const key = `${artistId}:${p.track.name}`;
    const song = songs.get(key);
    if (song) song.plays++;
    else songs.set(key, { ...p.track, artistId, plays: 1 });

    if (!p.album) continue;
    const album = albums.get(p.album.id);
    if (album) album.plays++;
    else albums.set(p.album.id, { ...p.album, plays: 1 });
  }

  const ranked = <T extends { id: string; plays: number }>(m: Map<string, T>) =>
    [...m.values()].sort((a, b) => b.plays - a.plays || a.id.localeCompare(b.id));

  const days: WindowSummary["days"] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push({ ymd: d, hours: byDay.get(d) ?? new Array<number>(24).fill(0) });

  return {
    start,
    end,
    plays: count,
    artists,
    songs: ranked(songs),
    albums: ranked(albums),
    hours,
    days,
    centerHour: usualHour(hours, count),
  };
}

/** The `n` most played artists. */
export function topArtists(v: Vec, n: number): { id: string; plays: number }[] {
  return Object.entries(v)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([id, plays]) => ({ id, plays }));
}

/** Share of listening two windows have in common: each artist counts up to their smaller share. */
function sharedListening(a: Vec, b: Vec): number | null {
  const total = (v: Vec) => Object.values(v).reduce((sum, n) => sum + n, 0);
  const totalA = total(a);
  const totalB = total(b);
  if (!totalA || !totalB) return null;
  let shared = 0;
  for (const [id, n] of Object.entries(a)) shared += Math.min(n / totalA, (b[id] ?? 0) / totalB);
  return Math.min(1, shared);
}

/**
 * Compares the last 56 days, up to this moment, with the same stretch 52 weeks earlier, cut off
 * at the same moment so today isn't set against a whole day. Each side's top `topN` artists
 * land in exactly one of kept, gained and lost.
 */
export function compareWindows(plays: ComparePlay[], at: Date, timeZone: string, topN = 8): Comparison {
  const today = localParts(at, timeZone).ymd;
  const start = addDays(today, 1 - WINDOW_DAYS);
  const yearBack = new Date(at.getTime() - YEAR_DAYS * 86_400_000);
  const now = summarize(plays, start, today, at, timeZone);
  const then = summarize(plays, addDays(start, -YEAR_DAYS), addDays(today, -YEAR_DAYS), yearBack, timeZone);

  const overlap = sharedListening(now.artists, then.artists);
  const kept: Comparison["kept"] = [];
  const gained: Comparison["gained"] = [];
  const lost: Comparison["lost"] = [];
  if (overlap != null) {
    const tops = [...topArtists(now.artists, topN), ...topArtists(then.artists, topN)];
    for (const id of new Set(tops.map((a) => a.id))) {
      const n = now.artists[id] ?? 0;
      const t = then.artists[id] ?? 0;
      if (n && t) kept.push({ id, now: n, then: t });
      else if (n) gained.push({ id, plays: n });
      else lost.push({ id, plays: t });
    }
    kept.sort((a, b) => b.now + b.then - (a.now + a.then) || a.id.localeCompare(b.id));
  }

  let hourShift: number | null = null;
  if (now.centerHour != null && then.centerHour != null) {
    hourShift = ((now.centerHour - then.centerHour + 36) % 24) - 12;
    if (hourShift === -12) hourShift = 12;
  }

  return { now, then, overlap, kept, gained, lost, hourShift };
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
