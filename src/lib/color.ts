import type { Palette } from "@/db/schema";

/** The four colors an era chapter is painted with. Pages stay black; only the accent changes. */
export type Theme = {
  bg: string; // page background: always black
  ink: string; // body text, contrast ≥ 10:1 on bg
  soft: string; // secondary text, contrast ≥ 4.5:1 on bg
  accent: string; // the one hint of color: the cover's loudest tone, contrast ≥ 4.5:1 on bg
};

const BLACK = "#000000";
const INK = "#ededed";
const SOFT = "#8c8c8c";

/** Black with a marigold hint: used before there are any eras, and for covers with no color. */
export const DEFAULT_THEME: Theme = { bg: BLACK, ink: INK, soft: SOFT, accent: "#ffc53d" };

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

type HSL = [number, number, number]; // hue 0–360, saturation and lightness 0–1

function toHsl(hex: string): HSL {
  const [r, g, b] = (parseHex(hex) ?? [0, 0, 0]).map((c) => c / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function fromHsl([h, s, l]: HSL): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return toHex([f(0) * 255, f(8) * 255, f(4) * 255]);
}

/** Blends `color` toward `toward` in small steps until it reaches `target` contrast on `bg`. */
function reach(color: string, bg: string, target: number, toward: string): string {
  for (let t = 0; t <= 1.0001; t += 0.04) {
    const c = mix(color, toward, t);
    if (contrast(c, bg) >= target) return c;
  }
  return toward;
}

const first = (...xs: (string | undefined)[]) => xs.find((x) => !!x && parseHex(x));

/** Below this saturation a cover reads as grey, and its hue is noise rather than color. */
const GREY = 0.04;

/**
 * Builds a chapter theme from a cover-art palette. The page stays black and the text
 * stays neutral; the cover only lends its loudest color, pushed vivid enough to read as a
 * hint against black. A grey cover borrows the default marigold.
 */
export function eraTheme(palette: Palette | null | undefined): Theme {
  if (!palette) return DEFAULT_THEME;
  const loud = first(palette.vibrant, palette.lightVibrant, palette.darkVibrant, palette.muted);
  if (!loud) return DEFAULT_THEME;
  const [h, s] = toHsl(loud);
  if (s < GREY) return DEFAULT_THEME;
  const accent = reach(fromHsl([h, Math.max(0.75, s), 0.58]), BLACK, 4.5, "#ffffff");
  return { bg: BLACK, ink: INK, soft: SOFT, accent };
}

/** The color of an era's vinyl: a black just off the page, so the disc reads against it. */
export function vinyl(theme: Theme): string {
  return mix(theme.accent, "#000000", 0.93);
}
