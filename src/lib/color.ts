import type { Palette } from "@/db/schema";

/** The four colors an era chapter is painted with. */
export type Theme = {
  bg: string; // page background, always dark
  ink: string; // body text, contrast ≥ 10:1 on bg
  soft: string; // secondary text, contrast ≥ 4.5:1 on bg
  accent: string; // chart bars and focus rings, contrast ≥ 3:1 on bg
};

export const DEFAULT_THEME: Theme = { bg: "#1b2230", ink: "#eef1f6", soft: "#a3adbd", accent: "#8db0f0" };

type RGB = [number, number, number];

function parseHex(hex: string): RGB | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: RGB): string {
  return "#" + [r, g, b].map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, "0")).join("");
}

/** Linear blend in sRGB: t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const x = parseHex(a) ?? [0, 0, 0];
  const y = parseHex(b) ?? [0, 0, 0];
  return toHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const rgb = parseHex(hex) ?? [0, 0, 0];
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Blends `color` toward `toward` in small steps until it reaches `target` contrast on `bg`. */
function reach(color: string, bg: string, target: number, toward: string): string {
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const c = mix(color, toward, t);
    if (contrast(c, bg) >= target) return c;
  }
  return toward;
}

const first = (...xs: (string | undefined)[]) => xs.find((x) => !!x && parseHex(x));

/**
 * Builds a chapter theme from a cover-art palette: a deep background taken from the
 * cover's dark tones, near-white text tinted with its light tones, and its most vivid
 * color for the chart. Every pair is checked for contrast, so any cover gives a
 * readable page.
 */
export function eraTheme(palette: Palette | null | undefined): Theme {
  if (!palette) return DEFAULT_THEME;
  const base = first(palette.darkMuted, palette.darkVibrant, palette.muted, palette.vibrant);
  if (!base) return DEFAULT_THEME;

  // Darken until the background is deep enough for light text (luminance ≤ 0.035).
  let bg = base;
  for (let t = 0.05; luminance(bg) > 0.035 && t <= 0.9; t += 0.05) bg = mix(base, "#000000", t);

  const light = first(palette.lightMuted, palette.lightVibrant) ?? "#ffffff";
  const ink = reach(mix(light, "#ffffff", 0.7), bg, 10, "#ffffff");
  const soft = reach(mix(ink, bg, 0.4), bg, 4.5, ink);
  const accent = reach(first(palette.vibrant, palette.lightVibrant, palette.muted) ?? ink, bg, 3, "#ffffff");
  return { bg, ink, soft, accent };
}
