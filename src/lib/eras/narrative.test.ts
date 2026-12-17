import { describe, expect, it } from "vitest";
import { eraDateLabel, eraFacts, templateNarrative, type NamedEra } from "./narrative";

function era(overrides: Partial<NamedEra> = {}): NamedEra {
  return {
    startDate: "2026-09-07",
    endDate: "2026-11-29",
    ongoing: false,
    weeks: 12,
    totalPlays: 400,
    topArtists: [
      { name: "NF", plays: 120 },
      { name: "Ken Carson", plays: 60 },
      { name: "Juice WRLD", plays: 30 },
      { name: "Bryant Barnes", plays: 20 },
    ],
    topTracks: [{ name: "Hope", artist: "NF", plays: 40 }],
    oneAlbum: null,
    listeningWindow: "late night",
    replayRatio: 3.14,
    newArtistShare: 0.123,
    similarityToPrevious: 0.21,
    ...overrides,
  };
}

describe("eraDateLabel", () => {
  it("uses one month, a range, or a range across years", () => {
    expect(eraDateLabel("2026-12-07", "2026-12-27")).toBe("Dec 2026");
    expect(eraDateLabel("2026-09-07", "2026-11-29")).toBe("Sept–Nov 2026");
    expect(eraDateLabel("2025-12-01", "2026-02-22")).toBe("Dec 2025–Feb 2026");
  });

  it("labels weeks that straddle a month by the month most of the week is in", () => {
    // Mon Aug 31 – Sun Sep 6 is mostly September; Mon Nov 30 – Sun Dec 6 is mostly December.
    expect(eraDateLabel("2026-08-31", "2026-10-04")).toBe("Sept–Oct 2026");
    expect(eraDateLabel("2026-09-07", "2026-11-01")).toBe("Sept–Oct 2026");
  });

  it("handles a single week", () => {
    expect(eraDateLabel("2026-12-14", "2026-12-20")).toBe("Dec 2026");
  });
});

describe("eraFacts", () => {
  it("summarizes the era with shares, neighbors, and rounded numbers", () => {
    const prev = era({ topArtists: [{ name: "Drake", plays: 10 }] });
    const next = era({ topArtists: [{ name: "Playboi Carti", plays: 10 }, { name: "Ken Carson", plays: 5 }] });
    const facts = eraFacts(era(), prev, next);
    expect(facts.dates).toBe("Sept–Nov 2026");
    expect(facts.topArtists[0]).toEqual({ name: "NF", shareOfPlays: "30%" });
    expect(facts.playsPerDistinctSong).toBe(3.1);
    expect(facts.playsByArtistsNewToYou).toBe("12%");
    expect(facts.overlapWithPreviousEra).toBe("21%");
    expect(facts.previousEraTopArtists).toEqual(["Drake"]);
    expect(facts.nextEraTopArtists).toEqual(["Playboi Carti", "Ken Carson"]);
    expect(facts.dominantAlbum).toBeNull();
  });

  it("leaves out the new-artist stat when it can't be known", () => {
    expect(eraFacts(era({ newArtistShare: null }), null, null)).not.toHaveProperty("playsByArtistsNewToYou");
    expect(eraFacts(era({ newArtistShare: 0 }), null, null).playsByArtistsNewToYou).toBe("0%");
  });

  it("marks the first and last eras by leaving out the missing neighbor", () => {
    const facts = eraFacts(era({ similarityToPrevious: null }), null, null);
    expect(facts.previousEraTopArtists).toBeNull();
    expect(facts.nextEraTopArtists).toBeNull();
    expect(facts.overlapWithPreviousEra).toBeNull();
  });
});

describe("templateNarrative", () => {
  it("writes plain text from the data alone", () => {
    const next = era({ topArtists: [{ name: "Playboi Carti", plays: 10 }] });
    expect(templateNarrative(era(), next)).toEqual({
      title: "Sept–Nov 2026: NF",
      blurb: "NF and Ken Carson, mostly late night.",
      transition: "Then Playboi Carti.",
    });
  });

  it("names the album in a one-album era and drops the transition for the last era", () => {
    const t = templateNarrative(era({ oneAlbum: { name: "Hope", share: 0.5 }, listeningWindow: "all day" }), null);
    expect(t).toEqual({ title: "Sept–Nov 2026: Hope", blurb: "NF and Ken Carson.", transition: null });
  });
});
