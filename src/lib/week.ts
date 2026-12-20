/**
 * The last seven days laid out as a record: one groove per day, the time of day running
 * clockwise around it. Pure: no database access.
 */
import { addDays, localParts } from "./eras/time";
import { dateTime } from "./format";

export const WEEK_DAYS = 7;
/** Used when neither the play nor the song says how long it was. */
const DEFAULT_MS = 180_000;

/* Geometry, in the disc's own units (the SVG viewBox). */
export const CENTER = 500;
export const OUTER_RADIUS = 470; // the oldest day
export const GROOVE_GAP = 45;
/** Degrees left empty at the top, for the day labels. */
export const TOP_GAP = 30;
/** Short songs still need to be visible. */
const MIN_SWEEP = 1.2;
/** How many degrees off an arc still counts as pointing at it. */
const HIT_SLOP = 4;

export type WeekPlay = {
  playedAt: Date;
  source: "export" | "poll";
  msPlayed: number | null;
  durationMs: number | null;
  trackId: string;
  name: string;
  artist: string | null;
  imageUrl: string | null;
  previewUrl: string | null;
};

export type Mark = {
  key: string;
  day: number; // index into the week, 0 = oldest
  angle: number; // where the arc starts, degrees clockwise from the top
  sweep: number; // degrees
  when: string; // "Dec 14, 2026 at 3:12 pm"
  trackId: string;
  name: string;
  artist: string | null;
  imageUrl: string | null;
  previewUrl: string | null;
};

export type WeekDay = { ymd: string; marks: Mark[] };

const DEGREES_PER_MINUTE = (360 - TOP_GAP) / (24 * 60);

/** Where a minute of the day sits, in degrees clockwise from the top. */
export const markAngle = (minute: number) => TOP_GAP / 2 + minute * DEGREES_PER_MINUTE;

export const grooveRadius = (day: number) => OUTER_RADIUS - day * GROOVE_GAP;

/** The seven local dates ending today, each with its plays in the order they started. */
export function buildWeek(plays: WeekPlay[], at: Date, timeZone: string): WeekDay[] {
  const today = localParts(at, timeZone).ymd;
  const days: WeekDay[] = Array.from({ length: WEEK_DAYS }, (_, i) => ({
    ymd: addDays(today, i + 1 - WEEK_DAYS),
    marks: [],
  }));
  const dayOf = new Map(days.map((d, i) => [d.ymd, i]));

  // An exported timestamp is when playback stopped; step back to where it began.
  const started = plays
    .filter((p) => p.playedAt <= at)
    .map((p) => ({
      ...p,
      start: new Date(p.playedAt.getTime() - (p.source === "export" ? (p.msPlayed ?? 0) : 0)),
    }))
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  for (const p of started) {
    const { ymd, hour, minute } = localParts(p.start, timeZone);
    const day = dayOf.get(ymd);
    if (day === undefined) continue;
    const angle = markAngle(hour * 60 + minute);
    const minutes = (p.msPlayed ?? p.durationMs ?? DEFAULT_MS) / 60_000;
    days[day].marks.push({
      key: `${p.trackId}@${p.playedAt.getTime()}`,
      day,
      angle,
      // A song that runs past midnight stops at the gap rather than wrapping into it.
      sweep: Math.min(Math.max(MIN_SWEEP, minutes * DEGREES_PER_MINUTE), 360 - TOP_GAP / 2 - angle),
      when: dateTime(p.start.toISOString(), timeZone),
      trackId: p.trackId,
      name: p.name,
      artist: p.artist,
      imageUrl: p.imageUrl,
      previewUrl: p.previewUrl,
    });
  }
  return days;
}

/** How far an angle is from a mark's arc, in degrees; 0 when it's on the arc. */
const miss = (m: Mark, angle: number) => Math.max(0, m.angle - angle, angle - (m.angle + m.sweep));

const nearest = (marks: Mark[], angle: number) =>
  marks.reduce<Mark | null>((best, m) => (!best || miss(m, angle) <= miss(best, angle) ? m : best), null);

/** The play under a point on the disc. The latest wins where arcs overlap, as it's drawn on top. */
export function findMark(days: WeekDay[], x: number, y: number): Mark | null {
  const radius = Math.hypot(x - CENTER, y - CENTER);
  const day = Math.round((OUTER_RADIUS - radius) / GROOVE_GAP);
  if (day < 0 || day >= days.length) return null;
  const angle = ((Math.atan2(x - CENTER, CENTER - y) * 180) / Math.PI + 360) % 360;
  const mark = nearest(days[day].marks, angle);
  return mark && miss(mark, angle) <= HIT_SLOP ? mark : null;
}

export type Step = "earlier" | "later" | "olderDay" | "newerDay";

/**
 * Where the arrow keys go: to the previous or next play, or to the play at the closest time
 * on the next day that has any. Stays put at either end.
 */
export function stepMark(days: WeekDay[], from: Mark, step: Step): Mark {
  if (step === "earlier" || step === "later") {
    const all = days.flatMap((d) => d.marks);
    const i = all.findIndex((m) => m.key === from.key);
    return all[i + (step === "later" ? 1 : -1)] ?? from;
  }
  const by = step === "newerDay" ? 1 : -1;
  for (let day = from.day + by; day >= 0 && day < days.length; day += by) {
    const mark = nearest(days[day].marks, from.angle);
    if (mark) return mark;
  }
  return from;
}
