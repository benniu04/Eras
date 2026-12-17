import { describe, expect, it } from "vitest";
import { pickTracks, playlistContent, playlistDescription } from "./playlist";

describe("pickTracks", () => {
  it("orders by plays, breaking ties by the earliest first play", () => {
    const picked = pickTracks([
      { trackId: "a", plays: 3, firstPlayedAt: 300 },
      { trackId: "b", plays: 9, firstPlayedAt: 200 },
      { trackId: "c", plays: 3, firstPlayedAt: 100 },
    ]);
    expect(picked).toEqual(["b", "c", "a"]);
  });

  it("orders full ties the same way whatever order they arrive in", () => {
    const a = { trackId: "a", plays: 2, firstPlayedAt: 100 };
    const b = { trackId: "b", plays: 2, firstPlayedAt: 100 };
    expect(pickTracks([b, a])).toEqual(pickTracks([a, b]));
  });

  it("caps the list", () => {
    const counts = Array.from({ length: 50 }, (_, i) => ({ trackId: `t${i}`, plays: 50 - i, firstPlayedAt: i }));
    const picked = pickTracks(counts);
    expect(picked).toHaveLength(30);
    expect(picked[0]).toBe("t0");
    expect(picked.at(-1)).toBe("t29");
  });
});

describe("playlistDescription", () => {
  it("joins the dates and blurb", () => {
    expect(playlistDescription("Sept–Nov 2026", "Late nights with NF.")).toBe("Sept–Nov 2026. Late nights with NF.");
  });

  it("falls back when there is no blurb", () => {
    expect(playlistDescription("May 2025", null)).toBe("May 2025. Made with Eras.");
  });

  it("cuts long blurbs at a word, within the limit", () => {
    const blurb = "word ".repeat(100).trim() + ".";
    const d = playlistDescription("Sept–Nov 2026", blurb);
    expect(d.length).toBeLessThanOrEqual(300);
    expect(d.endsWith("word…")).toBe(true);
  });
});

describe("playlistContent", () => {
  const era = { startDate: "2026-09-07", endDate: "2026-11-29", title: "Sept–Nov 2026: Late nights", blurb: "Mostly NF." };
  const counts = Array.from({ length: 40 }, (_, i) => ({ trackId: `t${i}`, plays: 100 - i, firstPlayedAt: i }));
  const bump = (index: number, plays: number) => counts.map((c, i) => (i === index ? { ...c, plays } : c));
  const hash = playlistContent(era, counts).hash;

  it("changes when a song outside the top 5 enters the playlist", () => {
    expect(playlistContent(era, bump(35, 80)).hash).not.toBe(hash);
  });

  it("changes when songs inside the playlist swap places", () => {
    expect(playlistContent(era, bump(20, 81.5)).hash).not.toBe(hash);
  });

  it("stays the same when plays change but the playlist wouldn't", () => {
    expect(playlistContent(era, bump(39, 62)).hash).toBe(hash);
  });

  it("changes with the name or the description", () => {
    expect(playlistContent({ ...era, title: "Sept–Nov 2026: Nights" }, counts).hash).not.toBe(hash);
    expect(playlistContent({ ...era, blurb: "All NF." }, counts).hash).not.toBe(hash);
    expect(playlistContent({ ...era, endDate: "2026-12-27" }, counts).hash).not.toBe(hash);
  });
});
