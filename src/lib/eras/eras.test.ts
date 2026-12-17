import { describe, expect, it } from "vitest";
import { buildEras } from "./build";
import { ERA_CONFIG } from "./config";
import { computeEraFeatures } from "./features";
import { findDiscoveries, firstSongOfEra } from "./firsts";
import { segmentEras } from "./segment";
import { addDays, weekStartOf } from "./time";
import type { PlayRecord, WeekSummary } from "./types";
import { summarizeWeeks } from "./weeks";

const TZ = "America/Los_Angeles";

function week(i: number, shares: Record<string, number>): WeekSummary {
  return {
    weekStart: addDays("2026-01-05", i * 7),
    artistShares: shares,
    totalPlays: 50,
    hourHistogram: new Array(24).fill(0),
    replayRatio: 1.5,
  };
}

function weeksOf(n: number, shares: Record<string, number>, offset = 0): WeekSummary[] {
  return Array.from({ length: n }, (_, i) => week(i + offset, shares));
}

function play(id: number, iso: string, trackId: string, artists: string[], albumId = `al-${trackId}`): PlayRecord {
  return { id, playedAt: new Date(iso), trackId, albumId, artistIds: artists, msPlayed: null };
}

const A = { a1: 0.5, a2: 0.3, a3: 0.2 };
const A_NOISY = { a1: 0.4, a2: 0.3, x: 0.3 };
const B = { b1: 0.6, b2: 0.4 };

describe("weekStartOf", () => {
  it("buckets by local Monday, not UTC", () => {
    // 00:30 Monday in LA is 07:30 UTC.
    expect(weekStartOf(new Date("2026-03-09T07:30:00Z"), TZ)).toBe("2026-03-09");
    // 23:30 Sunday in LA is already Monday in UTC, but locally it's still last week.
    expect(weekStartOf(new Date("2026-03-09T06:30:00Z"), TZ)).toBe("2026-03-02");
  });

  it("is unaffected by DST changes", () => {
    // US DST starts Sun Mar 8 2026 and ends Sun Nov 1 2026.
    expect(weekStartOf(new Date("2026-03-08T10:00:00Z"), TZ)).toBe("2026-03-02");
    expect(weekStartOf(new Date("2026-11-01T09:30:00Z"), TZ)).toBe("2026-10-26");
  });
});

describe("summarizeWeeks", () => {
  it("splits credit across artists and tracks replays and hours", () => {
    const plays = [
      play(1, "2026-01-06T20:00:00Z", "t1", ["a", "b"]),
      play(2, "2026-01-06T21:00:00Z", "t1", ["a", "b"]),
      play(3, "2026-01-07T20:00:00Z", "t2", ["a"]),
      play(4, "2026-01-14T20:00:00Z", "t3", ["c"]),
    ];
    const [w1, w2] = summarizeWeeks(plays, TZ);
    expect(w1.weekStart).toBe("2026-01-05");
    expect(w1.totalPlays).toBe(3);
    expect(w1.artistShares.a).toBeCloseTo(2 / 3);
    expect(w1.artistShares.b).toBeCloseTo(1 / 3);
    expect(w1.replayRatio).toBeCloseTo(1.5);
    expect(w1.hourHistogram[12]).toBe(2); // 20:00 UTC = 12:00 PST
    expect(w2.weekStart).toBe("2026-01-12");
    expect(w2.artistShares).toEqual({ c: 1 });
  });
});

describe("segmentEras", () => {
  it("finds two eras when the artist mix switches cleanly", () => {
    const weeks = [...weeksOf(6, A), ...weeksOf(6, B, 6)];
    const eras = segmentEras(weeks);
    expect(eras.map((e) => e.weeks.length)).toEqual([6, 6]);
    expect(eras[1].weeks[0].weekStart).toBe(weeks[6].weekStart);
  });

  it("doesn't split on week-to-week noise", () => {
    const weeks = Array.from({ length: 10 }, (_, i) => week(i, i % 2 ? A_NOISY : A));
    expect(segmentEras(weeks)).toHaveLength(1);
  });

  it("ignores a one-week blip", () => {
    const weeks = Array.from({ length: 10 }, (_, i) => week(i, i === 5 ? B : A));
    expect(segmentEras(weeks)).toHaveLength(1);
  });

  it("merges an era shorter than the minimum into a neighbor", () => {
    const weeks = [...weeksOf(5, A), ...weeksOf(2, { c1: 1 }, 5), ...weeksOf(5, B, 7)];
    const eras = segmentEras(weeks);
    expect(eras.every((e) => e.weeks.length >= ERA_CONFIG.minEraWeeks)).toBe(true);
    expect(eras.flatMap((e) => e.weeks)).toEqual(weeks); // nothing lost or reordered
  });

  it("handles empty and very short histories", () => {
    expect(segmentEras([])).toEqual([]);
    expect(segmentEras([week(0, A), week(1, B)])).toHaveLength(1);
  });
});

/**
 * 4 weeks of artist A late at night (one album), then 4 weeks of artist B in the morning,
 * Jan 5 – Mar 1, 2026. B is first heard with a single play in week 3, two weeks before
 * B's era begins.
 */
function twoEraHistory(): PlayRecord[] {
  const plays: PlayRecord[] = [];
  let id = 1;
  for (let w = 0; w < 8; w++) {
    const day = addDays("2026-01-05", w * 7 + 2);
    for (let k = 0; k < 10; k++) {
      const mm = String(k).padStart(2, "0");
      if (w < 4) plays.push(play(id++, `${day}T07:${mm}:00Z`, `ta${k % 3}`, ["A"], "albA")); // 23:xx PST
      else plays.push(play(id++, `${day}T16:${mm}:00Z`, `tb${k % 5}`, ["B"])); // 08:xx PST
    }
    if (w === 2) plays.push(play(id++, `${day}T08:00:00Z`, "tb0", ["B"]));
  }
  return plays.sort((a, b) => a.playedAt.getTime() - b.playedAt.getTime());
}

describe("buildEras", () => {
  const plays = twoEraHistory();
  const duringLastWeek = new Date("2026-02-26T20:00:00Z");
  const monthsLater = new Date("2026-06-01T20:00:00Z");
  const config = { ...ERA_CONFIG, discoveryGraceDays: 7 };

  it("produces weeks, eras, and discoveries ready to store", () => {
    const { weeks, eras, discoveries } = buildEras(plays, TZ, duringLastWeek, config);
    expect(weeks).toHaveLength(8);
    expect(eras.map((e) => [e.startDate, e.endDate])).toEqual([
      ["2026-01-05", "2026-02-01"],
      ["2026-02-02", "2026-03-01"],
    ]);
    expect(eras[1].topArtists[0].id).toBe("B");
    expect(eras[1].features).not.toHaveProperty("artistVector");
    expect(discoveries).toEqual([{ artistId: "B", firstPlayId: plays.find((p) => p.trackId === "tb0")!.id, eraIndex: 1 }]);
  });

  it("links each era to the id of its first song's play", () => {
    const { eras } = buildEras(plays, TZ, duringLastWeek, config);
    const first = plays.find((p) => p.id === eras[1].firstPlayId);
    expect(first?.trackId).toBe("tb0");
    expect(first?.playedAt.toISOString()).toBe("2026-02-04T16:00:00.000Z");
  });

  it("marks only a recent last era as ongoing", () => {
    expect(buildEras(plays, TZ, duringLastWeek).eras.map((e) => e.ongoing)).toEqual([false, true]);
    // A week after the last play still counts; months later it doesn't.
    expect(buildEras(plays, TZ, new Date("2026-03-05T20:00:00Z")).eras[1].ongoing).toBe(true);
    expect(buildEras(plays, TZ, monthsLater).eras[1].ongoing).toBe(false);
  });

  it("gives each era a stable fingerprint that changes only when the era does", () => {
    const a = buildEras(plays, TZ, monthsLater).eras;
    const b = buildEras(twoEraHistory(), TZ, monthsLater).eras;
    expect(a.map((e) => e.featuresHash)).toEqual(b.map((e) => e.featuresHash));
    expect(new Set(a.map((e) => e.featuresHash)).size).toBe(2);
    // Becoming "no longer ongoing" changes the last era's fingerprint (so its text can be
    // rewritten in the past tense) but not the earlier one's.
    const live = buildEras(plays, TZ, duringLastWeek).eras;
    expect(live[0].featuresHash).toBe(a[0].featuresHash);
    expect(live[1].featuresHash).not.toBe(a[1].featuresHash);
  });

  it("handles no plays", () => {
    expect(buildEras([], TZ)).toEqual({ weeks: [], eras: [], discoveries: [] });
  });
});

describe("era features, first songs, and discoveries", () => {
  const plays = twoEraHistory();
  const eras = computeEraFeatures(segmentEras(summarizeWeeks(plays, TZ)), plays, TZ);
  const [first, second] = eras.map((e) => e.features);

  it("detects both eras with their dates", () => {
    expect(eras).toHaveLength(2);
    expect(first.startDate).toBe("2026-01-05");
    expect(first.endDate).toBe("2026-02-01");
    expect(second.startDate).toBe("2026-02-02");
    expect(first.totalPlays + second.totalPlays).toBe(plays.length);
  });

  it("describes each era's character", () => {
    expect(first.topArtists[0].id).toBe("A");
    expect(first.listeningWindow).toBe("late night");
    expect(first.oneAlbumEra).toBe(true);
    expect(first.replayRatio).toBeCloseTo(41 / 4);
    expect(first.similarityToPrevious).toBeNull();

    expect(second.topArtists[0].id).toBe("B");
    expect(second.listeningWindow).toBe("morning");
    expect(second.oneAlbumEra).toBe(false);
    expect(second.similarityToPrevious).toBeLessThan(0.2);
    // B was already heard in era 1, so none of era 2's plays are by a new artist.
    const judged = computeEraFeatures(segmentEras(summarizeWeeks(plays, TZ)), plays, TZ, { ...ERA_CONFIG, discoveryGraceDays: 7 });
    expect(judged[1].features.newArtistShare).toBe(0);
  });

  it("doesn't say how new artists are in an era from the start of your history", () => {
    expect(first.newArtistShare).toBeNull();
  });

  it("holds that stat back for the whole grace period, and no longer", () => {
    const share = (discoveryGraceDays: number) =>
      computeEraFeatures(segmentEras(summarizeWeeks(plays, TZ)), plays, TZ, { ...ERA_CONFIG, discoveryGraceDays })[1].features
        .newArtistShare;
    // Era 2 starts Feb 2, 27 days after the local day of the first play (Jan 6).
    expect(share(28)).toBeNull();
    expect(share(27)).toBe(0);
  });

  it("still reports new artists once there's history to judge by", () => {
    const later = [
      ...Array.from({ length: 8 }, (_, w) => play(w + 1, `${addDays("2026-01-07", w * 7)}T20:00:00Z`, "ta", ["A"])),
      ...Array.from({ length: 4 }, (_, w) => play(w + 9, `${addDays("2026-03-04", w * 7)}T20:00:00Z`, "tb", ["B"])),
    ];
    const [, newEra] = computeEraFeatures(segmentEras(summarizeWeeks(later, TZ)), later, TZ);
    expect(newEra.features.newArtistShare).toBe(1);
  });

  it("picks the first play of the era's top track as its first song", () => {
    const song = firstSongOfEra(second, eras[1].plays);
    expect(song?.trackId).toBe(second.topTracks[0].id);
    expect(song?.playedAt.toISOString()).toBe("2026-02-04T16:00:00.000Z");
  });

  it("flags the day an artist who later defined an era was discovered", () => {
    const discoveries = findDiscoveries([first, second], plays, { ...ERA_CONFIG, discoveryGraceDays: 7 });
    expect(discoveries).toHaveLength(1);
    expect(discoveries[0]).toMatchObject({ artistId: "B", eraIndex: 1 });
    expect(discoveries[0].firstPlay.playedAt.toISOString()).toBe("2026-01-21T08:00:00.000Z");
  });

  it("doesn't count artists from the start of your history as discoveries", () => {
    expect(findDiscoveries([first, second], plays).map((d) => d.artistId)).not.toContain("A");
  });
});
