import type { Palette } from "@/db/schema";

/** The four colors an era chapter is painted with. */
export type Theme = {
  bg: string; // page background: deep, but saturated in the cover's hue
  ink: string; // body text, contrast ≥ 10:1 on bg
  soft: string; // secondary text, contrast ≥ 4.5:1 on bg
  accent: string; // era titles, chart bars, focus rings: the cover's loudest color, contrast ≥ 4.5:1 on bg
};

/** Midnight plum and marigold: used before there are any eras, and for covers with no palette. */
export const DEFAULT_THEME: Theme = { bg: "#1e0f3a", ink: "#f6f1ff", soft: "#b7a9d6", accent: "#ffc53d" };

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

/** The lightness at which a hue and saturation reach `lum` luminance (searched, since it isn't linear). */
function atLuminance(h: number, s: number, lum: number): string {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (luminance(fromHsl([h, s, mid])) > lum) hi = mid;
    else lo = mid;
  }
  return fromHsl([h, s, lo]);
}

const first = (...xs: (string | undefined)[]) => xs.find((x) => !!x && parseHex(x));

/** Below this saturation a cover reads as grey, and its hue is noise rather than color. */
const GREY = 0.04;

/**
 * Builds a chapter theme from a cover-art palette. The background keeps the cover's hue
 * but is deepened and given real saturation, so even a washed-out cover makes a rich
 * field rather than a muddy one. The accent is the cover's loudest color, pushed vivid.
 * Every pair is checked for contrast, so any cover gives a readable page.
 */
export function eraTheme(palette: Palette | null | undefined): Theme {
  if (!palette) return DEFAULT_THEME;
  const base = first(palette.darkVibrant, palette.vibrant, palette.darkMuted, palette.muted);
  if (!base) return DEFAULT_THEME;

  const [h, s] = toHsl(base);
  const grey = s < GREY;
  // Saturation is lifted to a floor of 0.38, but a nearly grey cover stays a near neutral.
  const bg = atLuminance(h, grey ? s : Math.min(0.72, Math.max(0.38, s * 1.6)), 0.03);

  const light = first(palette.lightVibrant, palette.lightMuted) ?? "#ffffff";
  const ink = reach(mix(light, "#ffffff", 0.75), bg, 10, "#ffffff");
  const soft = reach(mix(ink, bg, 0.35), bg, 4.5, ink);

  const loud = first(palette.vibrant, palette.lightVibrant, palette.muted);
  let accent: string;
  if (!loud || toHsl(loud)[1] < GREY) {
    accent = DEFAULT_THEME.accent; // a grey cover borrows marigold, so the page still has a voice
  } else {
    const [ah, as] = toHsl(loud);
    accent = fromHsl([ah, Math.max(0.7, as), 0.6]);
  }
  accent = reach(accent, bg, 4.5, "#ffffff");
  return { bg, ink, soft, accent };
}

/** The color of an era's vinyl: black with a trace of the chapter's hue. */
export function vinyl(theme: Theme): string {
  return mix(theme.bg, "#000000", 0.6);
}
