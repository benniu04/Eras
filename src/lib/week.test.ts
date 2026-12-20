import { describe, expect, it } from "vitest";
import { buildWeek, CENTER, findMark, grooveRadius, markAngle, stepMark, type WeekPlay } from "./week";

const TZ = "America/New_York";
const AT = new Date("2026-12-17T17:00:00Z"); // noon on a Thursday in New York

const play = (at: string, trackId = "t", extra: Partial<WeekPlay> = {}): WeekPlay => ({
  playedAt: new Date(at),
  source: "poll",
  msPlayed: null,
  durationMs: 180_000,
  trackId,
  name: trackId,
  artist: "a",
  imageUrl: null,
  previewUrl: null,
  ...extra,
});

/** The point on the disc at this day's groove and angle. */
function point(day: number, angle: number): [number, number] {
  const rad = (angle * Math.PI) / 180;
  return [CENTER + grooveRadius(day) * Math.sin(rad), CENTER - grooveRadius(day) * Math.cos(rad)];
}

describe("buildWeek", () => {
  it("holds the seven local dates ending today", () => {
    const week = buildWeek([], AT, TZ);
    expect(week.map((d) => d.ymd)).toEqual([
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
    ]);
  });

  it("files plays by local date and drops the ones outside the week", () => {
    const week = buildWeek(
      [
        play("2026-12-11T04:59:00Z", "before"), // Dec 10, 11:59 pm
        play("2026-12-11T05:00:00Z", "first"), // Dec 11, midnight
        play("2026-12-17T02:00:00Z", "evening"), // Dec 16, 9 pm
        play("2026-12-17T18:00:00Z", "later"), // after `at`
      ],
      AT,
      TZ,
    );
    expect(week.flatMap((d) => d.marks.map((m) => [d.ymd, m.trackId]))).toEqual([
      ["2026-12-11", "first"],
      ["2026-12-16", "evening"],
    ]);
  });

  it("places a play by the clock on a day the clocks change", () => {
    // Nov 1 2026 is 25 hours long in New York; 3 pm is still 3 pm on the dial.
    const week = buildWeek([play("2026-11-01T20:00:00Z")], new Date("2026-11-02T17:00:00Z"), TZ);
    expect(week[5].marks[0].angle).toBeCloseTo(markAngle(15 * 60));
  });

  it("starts an exported play where listening began", () => {
    const week = buildWeek([play("2026-12-15T17:10:00Z", "t", { source: "export", msPlayed: 600_000 })], AT, TZ);
    expect(week[4].marks[0].angle).toBeCloseTo(markAngle(12 * 60));
  });
});

describe("findMark", () => {
  const week = buildWeek([play("2026-12-15T17:00:00Z", "noon"), play("2026-12-16T17:00:00Z", "next")], AT, TZ);

  it("finds the play on the pointed-at groove", () => {
    expect(findMark(week, ...point(4, markAngle(12 * 60)))?.trackId).toBe("noon");
    expect(findMark(week, ...point(5, markAngle(12 * 60) + 2))?.trackId).toBe("next");
  });

  it("misses empty stretches, empty grooves, and the label", () => {
    expect(findMark(week, ...point(4, markAngle(18 * 60)))).toBeNull();
    expect(findMark(week, ...point(0, markAngle(12 * 60)))).toBeNull();
    expect(findMark(week, CENTER, CENTER)).toBeNull();
  });
});

describe("stepMark", () => {
  const week = buildWeek(
    [play("2026-12-13T17:00:00Z", "a"), play("2026-12-15T14:00:00Z", "b"), play("2026-12-15T23:00:00Z", "c")],
    AT,
    TZ,
  );
  const [a] = week[2].marks;
  const [b, c] = week[4].marks;

  it("walks plays in order, across days", () => {
    expect(stepMark(week, a, "later")).toBe(b);
    expect(stepMark(week, c, "earlier")).toBe(b);
    expect(stepMark(week, c, "later")).toBe(c);
  });

  it("jumps to the closest time on the next day with plays", () => {
    expect(stepMark(week, a, "newerDay")).toBe(b);
    expect(stepMark(week, c, "olderDay")).toBe(a);
    expect(stepMark(week, a, "olderDay")).toBe(a);
  });
});
