import { describe, expect, it } from "vitest";
import { circularMeanHour, compareWindows, describeShift, hourLabel, type WeekLite } from "./compare";
import { addDays } from "./eras/time";
import { posterYear } from "./poster";
import type { StoryEra } from "./story";

const CURRENT = "2026-12-14"; // a Monday

function week(weekStart: string, shares: Record<string, number>, plays: number, hour: number): WeekLite {
  const hourHistogram = new Array(24).fill(0);
  hourHistogram[hour] = plays;
  return { weekStart, totalPlays: plays, artistShares: shares, hourHistogram };
}

/** Eight weeks ending at `last`, all with the same mix. */
const span = (last: string, shares: Record<string, number>, plays: number, hour: number) =>
  Array.from({ length: 8 }, (_, i) => week(addDays(last, -7 * i), shares, plays, hour));

describe("compareWindows", () => {
  const yearAgo = addDays(CURRENT, -364);

  it("lines up the same weeks a year apart, on Mondays", () => {
    const c = compareWindows([], CURRENT);
    expect(c.now.start).toBe("2026-10-26");
    expect(c.now.end).toBe("2026-12-20");
    expect(c.then.start).toBe("2025-10-27");
    expect(c.then.end).toBe("2025-12-21");
  });

  it("finds kept, gained, and lost artists", () => {
    const weeks = [
      ...span(yearAgo, { a: 0.5, old: 0.5 }, 10, 15),
      ...span(CURRENT, { a: 0.5, fresh: 0.5 }, 10, 15),
    ];
    const c = compareWindows(weeks, CURRENT);
    expect(c.kept.map((k) => k.id)).toEqual(["a"]);
    expect(c.gained.map((g) => g.id)).toEqual(["fresh"]);
    expect(c.lost.map((l) => l.id)).toEqual(["old"]);
    expect(c.similarity).toBeCloseTo(0.5, 5);
    expect(c.now.plays).toBe(80);
  });

  it("ignores weeks outside both windows", () => {
    const weeks = [...span(CURRENT, { a: 1 }, 10, 15), week(addDays(CURRENT, -140), { z: 1 }, 99, 3)];
    const c = compareWindows(weeks, CURRENT);
    expect(c.now.artists.z).toBeUndefined();
    expect(c.then.plays).toBe(0);
  });

  it("has no score when a year ago is empty", () => {
    const c = compareWindows(span(CURRENT, { a: 1 }, 10, 15), CURRENT);
    expect(c.similarity).toBeNull();
    expect(c.kept).toEqual([]);
    expect(c.hourShift).toBeNull();
  });

  it("measures the time-of-day shift across midnight", () => {
    const weeks = [...span(yearAgo, { a: 1 }, 10, 22), ...span(CURRENT, { a: 1 }, 10, 1)];
    const c = compareWindows(weeks, CURRENT);
    expect(c.hourShift).toBeCloseTo(3, 5); // 10 pm → 1 am is three hours later, not 21 earlier
    expect(describeShift(c.hourShift, c.now.centerHour)).toBe("You listen about 3 hours later now, centered near 1 am.");
  });
});

describe("clock helpers", () => {
  it("averages hours on a circle", () => {
    const h = new Array(24).fill(0);
    h[23] = 1;
    h[1] = 1;
    expect(circularMeanHour(h)! % 24).toBeCloseTo(0, 5);
    expect(circularMeanHour(new Array(24).fill(0))).toBeNull();
  });

  it("labels hours", () => {
    expect(hourLabel(0)).toBe("midnight");
    expect(hourLabel(12)).toBe("noon");
    expect(hourLabel(15.2)).toBe("3 pm");
    expect(hourLabel(23.7)).toBe("midnight");
  });
});

describe("posterYear", () => {
  const era = (id: number, weeks: string[], artists: [string, number][]) =>
    ({
      id,
      weeks: weeks.map((weekStart) => ({ weekStart, plays: 10 })),
      artists: artists.map(([name, plays]) => ({ id: name, name, plays })),
    }) as unknown as StoryEra;

  it("keeps only the weeks of the chosen year", () => {
    const eras = [
      era(1, ["2025-12-22", "2025-12-29", "2026-01-05"], [["A", 30]]),
      era(2, ["2026-01-12", "2026-01-19"], [["B", 20]]),
    ];
    const p = posterYear(eras, 2026);
    expect(p.bands.map((b) => [b.era.id, b.weeks, b.plays])).toEqual([
      [1, 1, 10],
      [2, 2, 20],
    ]);
    expect(p.plays).toBe(30);
    expect(p.topArtist?.name).toBe("B"); // A had only a third of its era in 2026
    expect(p.years).toEqual([2025, 2026]);
  });

  it("is empty for a year with no eras", () => {
    expect(posterYear([era(1, ["2026-01-05"], [])], 2024).bands).toEqual([]);
  });
});
