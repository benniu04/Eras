import type { StoryEra } from "./story";

export type PosterBand = { era: StoryEra; weeks: number; plays: number };

export type PosterYear = {
  year: number;
  bands: PosterBand[]; // eras with at least one week in the year, oldest first
  plays: number;
  topArtist: { name: string; plays: number } | null;
  years: number[]; // every year that has an era, for switching
};

/** Picks out one calendar year from the story. Weeks belong to the year of their Monday. */
export function posterYear(eras: StoryEra[], year: number): PosterYear {
  const y = String(year);
  const bands = eras
    .map((era) => {
      const inYear = era.weeks.filter((w) => w.weekStart.startsWith(y));
      return { era, weeks: inYear.length, plays: inYear.reduce((s, w) => s + w.plays, 0) };
    })
    .filter((b) => b.weeks > 0);

  // Sum each era's top artists, weighted by the share of that era falling in this year.
  const totals = new Map<string, number>();
  for (const b of bands) {
    const share = b.weeks / Math.max(1, b.era.weeks.length);
    for (const a of b.era.artists) totals.set(a.name, (totals.get(a.name) ?? 0) + a.plays * share);
  }
  const [top] = [...totals].sort((a, b) => b[1] - a[1]);

  const years = new Set<number>();
  for (const e of eras) for (const w of e.weeks) years.add(Number(w.weekStart.slice(0, 4)));

  return {
    year,
    bands,
    plays: bands.reduce((s, b) => s + b.plays, 0),
    topArtist: top ? { name: top[0], plays: Math.round(top[1]) } : null,
    years: [...years].sort(),
  };
}
