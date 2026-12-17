import { describe, expect, it } from "vitest";
import { planImport, withoutExported, type ExportedPlay, type SavedPlay } from "./dedupe";

const T0 = Date.parse("2026-12-01T03:00:00Z");
const LENGTH = 200_000;
const exported = (offset: number, trackId = "a", msPlayed = LENGTH): ExportedPlay => ({ trackId, playedAt: new Date(T0 + offset), msPlayed });
const polled = (offset: number, trackId = "a"): SavedPlay => ({ trackId, playedAt: new Date(T0 + offset), source: "poll" });

describe("planImport", () => {
  it("matches a polled play that has milliseconds the export lacks", () => {
    const plan = planImport([exported(0)], [polled(123)]);
    expect(plan.insert).toEqual([]);
    expect(plan.alreadyPolled).toBe(1);
    expect(plan.widestGapMs).toBe(123);
  });

  it("matches a polled time at the start of the play", () => {
    expect(planImport([exported(0)], [polled(-LENGTH + 400)]).insert).toEqual([]);
  });

  it("matches up to 10 seconds away and no further", () => {
    expect(planImport([exported(0)], [polled(10_000)]).insert).toHaveLength(0);
    expect(planImport([exported(0)], [polled(10_001)]).insert).toHaveLength(1);
  });

  it("only matches the same track", () => {
    expect(planImport([exported(0, "a")], [polled(0, "b")]).insert).toHaveLength(1);
  });

  it("uses each polled play once, keeping a repeat the poller missed", () => {
    const plays = [exported(0), exported(LENGTH)];
    expect(planImport(plays, [polled(100)]).insert).toEqual([plays[1]]);
  });

  it("keeps 30-second repeats apart", () => {
    const plays = [0, 1, 2].map((i) => exported(i * 30_000, "a", 30_000));
    expect(planImport(plays, [polled(30_200)]).insert).toHaveLength(2);
  });

  it("pairs every play on a loop when the polled times are starts", () => {
    const plays = [0, 1, 2, 3].map((i) => exported(i * LENGTH));
    const starts = [0, 1, 2, 3].map((i) => polled((i - 1) * LENGTH + 300));
    const plan = planImport(plays, starts);
    expect(plan.insert).toEqual([]);
    expect(plan.unmatchedPolled).toEqual([]);
  });

  it("inserts nothing when the same export is imported again", () => {
    const plays = [0, 1, 2, 3, 4].map((i) => exported(i * LENGTH));
    const before = [polled(LENGTH + 250), polled(3 * LENGTH + 250)];
    const first = planImport(plays, before);
    expect(first.insert).toHaveLength(3);

    const after = [...before, ...first.insert.map((p): SavedPlay => ({ ...p, source: "export" }))];
    expect(planImport(plays, after).insert).toEqual([]);
  });

  it("doesn't let an exact match absorb a second play", () => {
    const plays = [exported(0), exported(5000)];
    expect(planImport(plays, [polled(0)]).insert).toEqual([plays[1]]);
  });

  it("pairs a loop when a polled start exactly equals the previous play's end", () => {
    const plays = [exported(0), exported(LENGTH)];
    expect(planImport(plays, [polled(-LENGTH + 300), polled(0)]).insert).toEqual([]);
  });

  it("counts an entry repeated across files once", () => {
    expect(planImport([exported(0), exported(0)], []).insert).toHaveLength(1);
  });

  it("reports unmatched polled plays, but only inside the export's range", () => {
    const inside = polled(500_000, "b");
    const plan = planImport([exported(0), exported(1_000_000)], [inside, polled(2_000_000)]);
    expect(plan.unmatchedPolled).toEqual([inside]);
  });
});

describe("withoutExported", () => {
  it("drops an imported play that comes back from the poller", () => {
    expect(withoutExported([polled(640)], [exported(0)])).toEqual([]);
  });

  it("keeps a replay, even one that started as the imported play ended", () => {
    const replay = polled(LENGTH + 100);
    expect(withoutExported([replay], [exported(0)])).toEqual([replay]);
  });

  it("drops only one polled play per imported play", () => {
    expect(withoutExported([polled(100), polled(9000)], [exported(0)])).toEqual([polled(9000)]);
  });

  it("only drops the same track", () => {
    expect(withoutExported([polled(100, "b")], [exported(0, "a")])).toHaveLength(1);
  });
});
