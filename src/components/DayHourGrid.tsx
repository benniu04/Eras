import type { CSSProperties } from "react";
import { hourLabel } from "@/lib/compare";
import { shortDate } from "@/lib/format";

type Day = { ymd: string; hours: number[] };

/** Short weeks get tall rows with every date labeled; long ones get thin rows labeled on Mondays. */
const SHORT = 14;

const isMonday = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay() === 1;

/**
 * Plays by date and hour: one row per day, midnight to midnight across. A cell's brightness
 * is its share of `max`, which is shared by the grids being compared so they read alike.
 */
export function DayHourGrid({ days, max, caption }: { days: Day[]; max: number; caption: string }) {
  if (days.length === 0) return null;
  const short = days.length <= SHORT;
  const rowHeight = short ? 18 : 8;
  // Square root, so an hour with one play still shows next to a busy one. Capped below
  // full white, so the busiest hour stays a hint on the black page rather than a glare.
  const strength = (n: number) => 0.14 + 0.6 * Math.sqrt(n / max);

  return (
    <figure>
      <div
        className="grid grid-cols-[3.25rem_repeat(24,minmax(0,1fr))] gap-[2px]"
        style={{ gridAutoRows: rowHeight } as CSSProperties}
        aria-hidden="true"
      >
        {days.map((d, i) => (
          <Row key={d.ymd} day={d} label={short || i === 0 || isMonday(d.ymd)} strength={strength} />
        ))}
      </div>
      <div className="text-soft mt-2 grid grid-cols-[3.25rem_1fr] text-[0.8125rem]" aria-hidden="true">
        <span />
        <div className="grid grid-cols-4">
          <span>midnight</span>
          <span>6 am</span>
          <span>noon</span>
          <span>6 pm</span>
        </div>
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
      <div className="sr-only">
        <table>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Plays</th>
              <th scope="col">Hours with plays</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.ymd}>
                <td>{shortDate(d.ymd)}</td>
                <td>{d.hours.reduce((a, b) => a + b, 0)}</td>
                <td>
                  {d.hours
                    .map((n, h) => (n ? `${hourLabel(h)} (${n})` : null))
                    .filter(Boolean)
                    .join(", ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

function Row({ day, label, strength }: { day: Day; label: boolean; strength: (n: number) => number }) {
  return (
    <>
      {/* Thin rows are shorter than the text, so the label overflows instead of stretching its row. */}
      <span className="text-soft flex items-center whitespace-nowrap text-[0.8125rem] leading-none">
        {label ? shortDate(day.ymd) : null}
      </span>
      {day.hours.map((n, h) =>
        n > 0 ? (
          <div key={h} className="group relative">
            <div className="bg-ink size-full rounded-[2px]" style={{ opacity: strength(n) }} />
            <div className="bg-ink pointer-events-none text-black absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-md px-2.5 py-1 text-[0.8125rem] font-medium group-hover:block">
              {shortDate(day.ymd)}, {hourLabel(h)}: <span className="tabular">{n}</span> {n === 1 ? "play" : "plays"}
            </div>
          </div>
        ) : (
          <div key={h} className="bg-ink/[0.04] rounded-[2px]" />
        ),
      )}
    </>
  );
}
