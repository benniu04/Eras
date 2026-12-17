/**
 * Pure helpers for era narratives: the date label, the facts sent to the model, and a
 * template fallback. No API or database access.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "June", "July", "Aug", "Sept", "Oct", "Nov", "Dec"];

function ymdParts(ymd: string): { year: number; month: number } {
  const d = new Date(`${ymd}T00:00:00Z`);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
}

function shift(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * "Dec 2026", "Sept–Nov 2026", or "Dec 2025–Feb 2026". Eras start on a Monday and end on
 * a Sunday, so a week that straddles two months is counted by its Thursday, which keeps
 * an era starting Mon Aug 31 from being labeled "Aug".
 */
export function eraDateLabel(startDate: string, endDate: string): string {
  const s = ymdParts(shift(startDate, 3));
  const e = ymdParts(shift(endDate, -3));
  if (s.year === e.year && s.month === e.month) return `${MONTHS[s.month]} ${s.year}`;
  if (s.year === e.year) return `${MONTHS[s.month]}–${MONTHS[e.month]} ${s.year}`;
  return `${MONTHS[s.month]} ${s.year}–${MONTHS[e.month]} ${e.year}`;
}

export type NamedEra = {
  startDate: string;
  endDate: string;
  ongoing: boolean;
  weeks: number;
  totalPlays: number;
  topArtists: { name: string; plays: number }[];
  topTracks: { name: string; artist: string | null; plays: number }[];
  oneAlbum: { name: string; share: number } | null;
  listeningWindow: string;
  replayRatio: number;
  newArtistShare: number | null;
  similarityToPrevious: number | null;
};

/** Compact facts for one era plus its neighbors' top artists, as sent to the model. */
export function eraFacts(era: NamedEra, prev: NamedEra | null, next: NamedEra | null) {
  const pct = (x: number) => Math.round(x * 100);
  return {
    dates: eraDateLabel(era.startDate, era.endDate),
    weeks: era.weeks,
    ongoing: era.ongoing,
    totalPlays: era.totalPlays,
    topArtists: era.topArtists.slice(0, 5).map((a) => ({
      name: a.name,
      shareOfPlays: `${pct(a.plays / Math.max(era.totalPlays, 1))}%`,
    })),
    topTracks: era.topTracks.slice(0, 5).map((t) => ({ name: t.name, artist: t.artist, plays: t.plays })),
    dominantAlbum: era.oneAlbum ? { name: era.oneAlbum.name, shareOfPlays: `${pct(era.oneAlbum.share)}%` } : null,
    mostlyListened: era.listeningWindow,
    playsPerDistinctSong: Math.round(era.replayRatio * 10) / 10,
    // Left out, not sent as null, when there's too little history to know.
    ...(era.newArtistShare === null ? {} : { playsByArtistsNewToYou: `${pct(era.newArtistShare)}%` }),
    previousEraTopArtists: prev ? prev.topArtists.slice(0, 3).map((a) => a.name) : null,
    overlapWithPreviousEra: era.similarityToPrevious === null ? null : `${pct(era.similarityToPrevious)}%`,
    nextEraTopArtists: next ? next.topArtists.slice(0, 3).map((a) => a.name) : null,
  };
}

export type Narrative = { title: string; blurb: string; transition: string | null };

/** Plain, data-only text used when the model can't be reached. */
export function templateNarrative(era: NamedEra, next: NamedEra | null): Narrative {
  const label = eraDateLabel(era.startDate, era.endDate);
  const [first, second] = era.topArtists;
  const title = era.oneAlbum
    ? `${label}: ${era.oneAlbum.name}`
    : first
      ? `${label}: ${first.name}`
      : label;
  const names = [first?.name, second?.name].filter(Boolean).join(" and ");
  const when = era.listeningWindow === "all day" ? "" : `, mostly ${era.listeningWindow}`;
  const blurb = names ? `${names}${when}.` : `${era.totalPlays} plays${when}.`;
  const transition = next?.topArtists[0] ? `Then ${next.topArtists[0].name}.` : null;
  return { title, blurb, transition };
}

/** Splits "Sept–Nov 2026: The late-night synth era" into its date and phrase. */
export function splitTitle(title: string | null, fallbackPhrase: string): { phrase: string } {
  if (!title) return { phrase: fallbackPhrase };
  const i = title.indexOf(": ");
  return { phrase: i >= 0 ? title.slice(i + 2) : title };
}
