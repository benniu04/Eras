import { hourLabel } from "@/lib/compare";

/**
 * Plays by hour of day, midnight to midnight. `max` is shared by the charts being
 * compared so their heights line up.
 */
export function HourChart({ hours, max, caption }: { hours: number[]; max: number; caption: string }) {
  const height = 96;
  return (
    <figure>
      <div className="border-line flex items-end gap-[3px] border-b" style={{ height }} aria-hidden="true">
        {hours.map((n, h) => (
          <div key={h} className="group relative flex h-full flex-1 items-end">
            {n > 0 ? (
              <div className="bg-ink/30 w-full rounded-t-[2px]" style={{ height: `${Math.max(3, (n / max) * height)}px` }} />
            ) : null}
            <div className="bg-ink pointer-events-none text-black absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-md px-2.5 py-1 text-[0.8125rem] font-medium group-hover:block">
              {hourLabel(h)}: <span className="tabular">{Math.round(n)}</span> plays
            </div>
          </div>
        ))}
      </div>
      <div className="text-soft mt-2 grid grid-cols-4 text-[0.8125rem]" aria-hidden="true">
        <span>midnight</span>
        <span>6 am</span>
        <span>noon</span>
        <span>6 pm</span>
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
      {/* sr-only can't shrink a table, so it goes on a wrapper: the rows would lengthen the page. */}
      <div className="sr-only">
        <table>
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
      </div>
    </figure>
  );
}
