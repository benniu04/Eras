import { inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { compareWindows, type Comparison } from "./compare";
import { eraTimeZone } from "./eras/rebuild";
import { addDays, weekStartOf } from "./eras/time";
import { loadStory, type StoryEra } from "./story";

const day = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`) / 86_400_000;

/** The era that covers most of [start, end], if any overlaps it. */
function eraFor(eras: StoryEra[], start: string, end: string): StoryEra | null {
  let best: StoryEra | null = null;
  let bestDays = 0;
  for (const e of eras) {
    const overlap = Math.min(day(end), day(e.endDate)) - Math.max(day(start), day(e.startDate)) + 1;
    if (overlap > bestDays) [best, bestDays] = [e, overlap];
  }
  return best;
}

export type ComparePage = {
  comparison: Comparison;
  names: Map<string, string>;
  nowEra: StoryEra | null;
  thenEra: StoryEra | null;
  firstPlayAt: string | null;
};

export async function loadComparison(now: Date = new Date()): Promise<ComparePage> {
  const tz = eraTimeZone();
  const [weeks, story] = await Promise.all([db.select().from(schema.weeks), loadStory()]);
  // End at the last finished week: the current week is partial, and comparing it against a
  // full week a year ago would make "Now" look quieter than it is.
  const lastFullWeek = addDays(weekStartOf(now, tz), -7);
  const comparison = compareWindows(weeks, lastFullWeek);

  const ids = [
    ...new Set([
      ...comparison.kept.map((k) => k.id),
      ...comparison.gained.map((g) => g.id),
      ...comparison.lost.map((l) => l.id),
      ...Object.keys(comparison.now.artists),
      // The "A year ago" column lists then.artists directly, and kept/lost are empty
      // when one side has no plays, so its names have to be fetched too.
      ...Object.keys(comparison.then.artists),
    ]),
  ];
  const rows = ids.length
    ? await db.select({ id: schema.artists.id, name: schema.artists.name }).from(schema.artists).where(inArray(schema.artists.id, ids))
    : [];

  return {
    comparison,
    names: new Map(rows.map((r) => [r.id, r.name])),
    nowEra: eraFor(story.eras, comparison.now.start, comparison.now.end),
    thenEra: eraFor(story.eras, comparison.then.start, comparison.then.end),
    firstPlayAt: story.firstPlayAt,
  };
}
