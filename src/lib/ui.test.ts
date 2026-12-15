import { describe, expect, it } from "vitest";
import { contrast, DEFAULT_THEME, eraTheme, mix } from "./color";
import { dateTime, longDate, shortDate } from "./format";
import { signSession, verifySession } from "./session";
import { splitTitle } from "./eras/narrative";

describe("eraTheme", () => {
  const covers = {
    neon: { vibrant: "#e83fb0", darkVibrant: "#6a0f4d", lightVibrant: "#f7a8dc", muted: "#9c6f8a", darkMuted: "#4a3242", lightMuted: "#d8c2cf" },
    pale: { vibrant: "#f2e6a0", lightVibrant: "#fffbe8", muted: "#e8e2cc", lightMuted: "#fbfaf4" }, // no dark swatches
    dark: { darkMuted: "#050505", darkVibrant: "#0a0a0a", vibrant: "#111111" }, // a black cover
  };

  it("keeps every color readable on any cover", () => {
    for (const p of Object.values(covers)) {
      const t = eraTheme(p);
      expect(contrast(t.ink, t.bg)).toBeGreaterThanOrEqual(10);
      expect(contrast(t.soft, t.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.accent, t.bg)).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps the page black and takes the accent hue from the cover", () => {
    const t = eraTheme(covers.neon);
    expect(t.bg).toBe("#000000");
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(t.accent.slice(i, i + 2), 16));
    expect(r).toBeGreaterThan(g); // the pink cover gives a pink accent
    expect(b).toBeGreaterThan(g);
  });

  it("falls back to the default theme without a palette", () => {
    expect(eraTheme(null)).toEqual(DEFAULT_THEME);
    expect(eraTheme({})).toEqual(DEFAULT_THEME);
  });

  it("mixes colors linearly", () => {
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
  });
});

describe("session cookie", () => {
  process.env.SESSION_SECRET = "test-secret";
  const now = Date.UTC(2026, 11, 14);

  it("round-trips the user id", () => {
    expect(verifySession(signSession("user_1", now), now)).toBe("user_1");
  });

  it("rejects tampering, other ids, and expiry", () => {
    const cookie = signSession("user_1", now);
    const [, exp, mac] = cookie.split(".");
    expect(verifySession(`${Buffer.from("someone_else").toString("base64url")}.${exp}.${mac}`, now)).toBeNull();
    expect(verifySession(cookie.slice(0, -2) + "xx", now)).toBeNull();
    expect(verifySession(cookie, now + 31 * 86_400_000)).toBeNull();
    expect(verifySession(undefined, now)).toBeNull();
    expect(verifySession("garbage", now)).toBeNull();
  });
});

describe("formatting", () => {
  it("formats dates without timezone drift", () => {
    expect(shortDate("2026-09-01")).toBe("Sept 1");
    expect(longDate("2026-12-14")).toBe("Dec 14, 2026");
  });

  it("formats instants in the given timezone", () => {
    // 02:30 UTC on Dec 15 is still the evening of Dec 14 in Los Angeles.
    expect(dateTime("2026-12-15T02:30:00Z", "America/Los_Angeles")).toBe("Dec 14, 2026 at 6:30 pm");
  });

  it("splits the date off a title", () => {
    expect(splitTitle("Sept–Nov 2026: The late-night synth era", "x").phrase).toBe("The late-night synth era");
    expect(splitTitle(null, "NF").phrase).toBe("NF");
  });
});
