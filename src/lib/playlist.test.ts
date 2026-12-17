import { describe, expect, it } from "vitest";
import { pickTracks, playlistDescription } from "./playlist";

describe("pickTracks", () => {
  it("orders by plays, breaking ties by the earliest first play", () => {
    const picked = pickTracks([
      { trackId: "a", plays: 3, firstPlayedAt: 300 },
      { trackId: "b", plays: 9, firstPlayedAt: 200 },
      { trackId: "c", plays: 3, firstPlayedAt: 100 },
    ]);
    expect(picked).toEqual(["b", "c", "a"]);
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
