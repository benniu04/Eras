import { shortDate } from "@/lib/format";

type Week = { weekStart: string; plays: number };

/**
 * Plays per week across one era, as thin bars. The scale is shared by every chapter
 * (`max` is the busiest week overall), so heights can be compared between eras.
 */
export function WeeklyChart({ weeks, max }: { weeks: Week[]; max: number }) {
  if (weeks.length === 0 || max === 0) return null;
  const peak = weeks.reduce((a, b) => (b.plays > a.plays ? b : a));
  const height = 112;

  return (
    <figure>
      <div className="border-soft/50 flex items-end gap-1 border-b-2" style={{ height }} aria-hidden="true">
        {weeks.map((w) => (
          <div key={w.weekStart} className="group relative flex h-full max-w-10 flex-1 items-end">
            <div
              className={`w-full rounded-t-md ${w === peak ? "bg-accent" : "bg-accent/55 group-hover:bg-accent"}`}
              style={{ height: `${Math.max(3, (w.plays / max) * height)}px` }}
            />
            <div className="bg-ink text-bg pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-md px-2.5 py-1 text-[0.8125rem] font-medium group-hover:block">
              Week of {shortDate(w.weekStart)}: <span className="tabular">{w.plays}</span> plays
            </div>
          </div>
        ))}
      </div>
      <figcaption className="text-soft mt-3 text-[0.9375rem]">
        Plays per week. Busiest: week of {shortDate(peak.weekStart)}, <span className="tabular">{peak.plays}</span> plays.
      </figcaption>
      <table className="sr-only">
        <caption>Plays per week</caption>
        <thead>
          <tr>
            <th scope="col">Week of</th>
            <th scope="col">Plays</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((w) => (
            <tr key={w.weekStart}>
              <td>{shortDate(w.weekStart)}</td>
              <td>{w.plays}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
