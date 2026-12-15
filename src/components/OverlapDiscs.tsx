import type { Theme } from "@/lib/color";
import { vinyl } from "@/lib/color";

/** Share of one circle's area covered by an equal circle whose center is `d` radii away. */
function lensShare(d: number): number {
  if (d >= 2) return 0;
  return (2 * Math.acos(d / 2) - (d / 2) * Math.sqrt(4 - d * d)) / Math.PI;
}

/** The center distance (in radii) at which two equal circles overlap by `share` of their area. */
export function discDistance(share: number): number {
  const target = Math.min(1, Math.max(0, share));
  let lo = 0;
  let hi = 2;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (lensShare(mid) > target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

type Disc = { theme: Theme; label: string };

/**
 * Now and a year ago as two records, overlapping by exactly the share of listening they
 * have in common. With nothing from a year ago, its disc is an empty outline.
 */
export function OverlapDiscs({ now, then, similarity }: { now: Disc; then: Disc | null; similarity: number | null }) {
  const r = 100;
  const d = similarity == null ? 1.7 : discDistance(similarity);
  const gap = d * r;
  const width = 2 * r + gap + 8;
  const left = 4 + r;
  const right = left + gap;

  const groove = (cx: number) =>
    [0.92, 0.82, 0.72, 0.62].map((f) => (
      <circle key={f} cx={cx} cy={r + 4} r={r * f} fill="none" stroke="#fff" strokeOpacity={0.07} strokeWidth={1} />
    ));

  return (
    <svg viewBox={`0 0 ${width} ${2 * r + 8}`} className="h-auto w-full max-w-[520px]" role="img" aria-label={
      similarity == null
        ? "Nothing from a year ago to overlap with yet."
        : `Two records overlapping by ${Math.round(similarity * 100)}%, the share of listening now and a year ago have in common.`
    }>
      {then ? (
        <g>
          <circle cx={left} cy={r + 4} r={r - 0.5} fill={vinyl(then.theme)} stroke="#fff" strokeOpacity={0.16} />
          {groove(left)}
          <circle cx={left} cy={r + 4} r={r * 0.3} fill="#8c8c8c" />
          <circle cx={left} cy={r + 4} r={r * 0.04} fill={then.theme.bg} />
        </g>
      ) : (
        <circle cx={left} cy={r + 4} r={r - 1} fill="none" stroke="currentColor" strokeOpacity={0.3} strokeWidth={1} strokeDasharray="4 6" />
      )}
      <g>
        <circle cx={right} cy={r + 4} r={r - 0.5} fill={vinyl(now.theme)} fillOpacity={then ? 0.92 : 1} stroke="#fff" strokeOpacity={0.16} />
        {groove(right)}
        <circle cx={right} cy={r + 4} r={r * 0.3} fill={now.theme.accent} />
        <circle cx={right} cy={r + 4} r={r * 0.04} fill={now.theme.bg} />
      </g>
      {then && similarity ? (
        <>
          <clipPath id="year-ago-disc">
            <circle cx={left} cy={r + 4} r={r} />
          </clipPath>
          {/* The shared listening: where the two records cover each other. */}
          <circle cx={right} cy={r + 4} r={r} fill={now.theme.accent} fillOpacity={0.3} clipPath="url(#year-ago-disc)" />
        </>
      ) : null}
    </svg>
  );
}
