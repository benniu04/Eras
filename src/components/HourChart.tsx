import { hourLabel } from "@/lib/compare";

/**
 * Plays by hour of day, midnight to midnight. `max` is shared by the charts being
 * compared so their heights line up.
 */
export function HourChart({ hours, max, caption }: { hours: number[]; max: number; caption: string }) {
  const height = 64;
  return (
    <figure>
      <div className="border-soft/40 flex items-end gap-[2px] border-b" style={{ height }} aria-hidden="true">
        {hours.map((n, h) => (
          <div key={h} className="group relative flex h-full flex-1 items-end">
            {n > 0 ? (
              <div className="bg-accent w-full rounded-t-[4px]" style={{ height: `${Math.max(2, (n / max) * height)}px` }} />
            ) : null}
            <div className="bg-ink text-bg pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-[3px] px-2 py-1 text-xs group-hover:block">
              {hourLabel(h)}: <span className="tabular">{Math.round(n)}</span> plays
            </div>
          </div>
        ))}
      </div>
      <div className="text-soft mt-1.5 grid grid-cols-4 text-xs" aria-hidden="true">
        <span>midnight</span>
        <span>6 am</span>
        <span>noon</span>
        <span>6 pm</span>
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
      <table className="sr-only">
        <thead>
          <tr>
            <th scope="col">Hour</th>
            <th scope="col">Plays</th>
          </tr>
        </thead>
        <tbody>
          {hours.map((n, h) => (
            <tr key={h}>
              <td>{hourLabel(h)}</td>
              <td>{Math.round(n)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
