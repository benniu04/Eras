import { describe, expect, it } from "vitest";
import { circularMeanHour, compareWindows, describeShift, hourLabel, type ComparePlay } from "./compare";
import { posterYear } from "./poster";
import type { StoryEra } from "./story";

const TZ = "America/New_York";
const AT = new Date("2026-12-17T17:00:00Z"); // noon on a Thursday in New York
const NOW = "2026-12-15T20:00:00Z";
const THEN = "2025-12-16T20:00:00Z";

const play = (at: string, artistIds: string[] = ["a"], track = "t", name = track, album = "al"): ComparePlay => ({
  playedAt: new Date(at),
  track: { id: track, name },
  album: { id: album, name: album, imageUrl: null },
  artistIds,
});
const times = (n: number, at: string, artist = "a") => Array.from({ length: n }, () => play(at, [artist]));
const compare = (plays: ComparePlay[], at = AT) => compareWindows(plays, at, TZ);

describe("compareWindows", () => {
  it("runs through today and lines up weekdays a year apart", () => {
    const c = compare([]);
    expect([c.now.start, c.now.end]).toEqual(["2026-10-23", "2026-12-17"]);
    expect([c.then.start, c.then.end]).toEqual(["2025-10-24", "2025-12-18"]);
  });

  it("counts the week in progress", () => {
    const c = compare([play("2026-12-14T14:00:00Z"), play("2026-12-17T16:59:00Z")]);
    expect(c.now.plays).toBe(2);
  });

  it("splits plays by local date and hour", () => {
    // 1 am UTC on Dec 16 is 8 pm on Dec 15 in New York.
    const c = compare([play("2026-12-16T01:00:00Z"), play("2026-12-16T01:30:00Z"), play("2026-12-17T14:00:00Z")]);
    expect(c.now.days).toHaveLength(56);
    expect(c.now.days[0].ymd).toBe("2026-10-23");
    const day = (ymd: string) => c.now.days.find((d) => d.ymd === ymd)!.hours;
    expect(day("2026-12-15")[20]).toBe(2);
    expect(day("2026-12-17")[9]).toBe(1);
    expect(day("2026-12-16").every((n) => n === 0)).toBe(true);
  });

  it("cuts a year ago off at the same moment as now", () => {
    const c = compare([play("2025-12-18T16:59:00Z"), play("2025-12-18T17:01:00Z"), play("2026-12-17T17:01:00Z")]);
    expect([c.now.plays, c.then.plays]).toEqual([0, 1]);
  });

  it("starts at local midnight, not UTC midnight", () => {
    const c = compare([play("2026-10-23T03:59:00Z"), play("2026-10-23T04:00:00Z")]);
    expect(c.now.plays).toBe(1);
  });

  it("uses the local date just after midnight UTC", () => {
    expect(compare([], new Date("2026-12-18T02:00:00Z")).now.end).toBe("2026-12-17");
  });

  it("ignores plays between the two windows", () => {
    const c = compare([play("2026-06-01T12:00:00Z")]);
    expect([c.now.plays, c.then.plays]).toEqual([0, 0]);
  });

  it("measures shared listening, not cosine similarity", () => {
    const others = ["b", "c", "d", "e", "f"].map((id) => play(NOW, [id]));
    const c = compare([...times(5, NOW), ...others, ...times(10, THEN)]);
    expect(c.overlap).toBeCloseTo(0.5, 5); // cosine would say 91%
  });

  it("shares everything with an identical mix, whatever the volume", () => {
    expect(compare([...times(3, NOW), ...times(30, THEN)]).overlap).toBeCloseTo(1, 5);
  });

  it("shares nothing with entirely different artists", () => {
    expect(compare([...times(3, NOW, "a"), ...times(3, THEN, "b")]).overlap).toBe(0);
  });

  it("finds kept, gained, and lost artists", () => {
    const c = compare([play(NOW, ["a"]), play(NOW, ["fresh"]), play(THEN, ["a"]), play(THEN, ["old"])]);
    expect(c.kept.map((k) => k.id)).toEqual(["a"]);
    expect(c.gained.map((g) => g.id)).toEqual(["fresh"]);
    expect(c.lost.map((l) => l.id)).toEqual(["old"]);
  });

  it("keeps an old favorite that slipped out of the top", () => {
    const busy = Array.from({ length: 20 }, (_, i) => times(5, NOW, `x${i}`)).flat();
    const c = compare([...busy, play(NOW, ["fav"]), ...times(50, THEN, "fav")]);
    expect(c.kept.map((k) => k.id)).toEqual(["fav"]);
  });

  it("puts every top artist in exactly one list", () => {
    const plays = Array.from({ length: 12 }, (_, i) => [...times(i + 1, NOW, `a${i}`), ...times(12 - i, THEN, `a${i + 4}`)]).flat();
    const c = compare(plays);
    const listed = [...c.kept, ...c.gained, ...c.lost].map((a) => a.id);
    expect(new Set(listed).size).toBe(listed.length);
    for (const i of [4, 5, 6, 7, 8, 9, 10, 11]) expect(listed).toContain(`a${i}`);
  });

  it("splits artist credit but counts the play once", () => {
    const c = compare([play(NOW, ["a", "b"])]);
    expect(c.now.artists).toEqual({ a: 0.5, b: 0.5 });
    expect(c.now.plays).toBe(1);
  });

  it("counts a single and its album cut as one song", () => {
    const c = compare([play(NOW, ["a"], "single", "Song", "s"), play(NOW, ["a"], "cut", "Song", "lp"), play(NOW, ["b"], "other", "Song", "lp")]);
    expect(c.now.songs.map((s) => s.plays)).toEqual([2, 1]);
    expect(c.now.albums.map((a) => [a.id, a.plays])).toEqual([["lp", 2], ["s", 1]]);
  });

  it("has no score when a year ago is empty", () => {
    const c = compare(times(40, NOW));
    expect(c.overlap).toBeNull();
    expect(c.kept).toEqual([]);
    expect(c.gained).toEqual([]);
    expect(c.hourShift).toBeNull();
  });

  it("measures the time-of-day shift across midnight", () => {
    const c = compare([...times(30, "2025-12-16T03:00:00Z"), ...times(30, "2026-12-15T06:00:00Z")]);
    expect(c.hourShift).toBeCloseTo(3, 5); // 10 pm → 1 am is three hours later, not 21 earlier
    expect(describeShift(c.hourShift, c.now.centerHour)).toBe("You listen about 3 hours later now, centered near 1 am.");
  });

  it("claims no usual time from a handful of plays", () => {
    expect(compare([...times(5, NOW), ...times(40, THEN)]).hourShift).toBeNull();
  });

  it("claims no usual time from listening spread around the clock", () => {
    const allDay = (date: string) =>
      Array.from({ length: 24 }, (_, h) => times(5, `${date}T${String(h).padStart(2, "0")}:00:00Z`)).flat();
    const c = compare([...allDay("2026-12-10"), play(NOW), ...allDay("2025-12-11"), play("2025-12-16T08:00:00Z")]);
    expect(c.hourShift).toBeNull();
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
