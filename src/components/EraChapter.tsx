import type { CSSProperties } from "react";
import { vinyl } from "@/lib/color";
import { dateTime, localYmd, longDate } from "@/lib/format";
import type { StoryEra } from "@/lib/story";
import { Record } from "./Record";
import { WeeklyChart } from "./WeeklyChart";

/**
 * Title width from era length: one week sets narrow (70), twelve weeks or more set at
 * the widest the face goes (150). Long eras look settled; short ones look like flings.
 */
export function titleWidth(weeks: number): number {
  return Math.round(Math.min(150, Math.max(70, 63 + weeks * 7.5)));
}

function Ranked({ label, items }: { label: string; items: { key: string; name: string; sub?: string | null; plays: number }[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="text-soft mb-3 text-[0.9375rem]">{label}</h3>
      <ol className="space-y-2">
        {items.map((it, i) => (
          <li key={it.key} className="flex items-baseline gap-3">
            <span className="text-accent tabular w-4 shrink-0 text-[0.9375rem] font-bold">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate">
              <span className={i === 0 ? "wide font-semibold" : undefined}>{it.name}</span>
              {it.sub ? <span className="text-soft"> by {it.sub}</span> : null}
            </span>
            <span className="text-soft tabular shrink-0 text-[0.9375rem]">{it.plays}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function EraChapter({ era, maxWeekPlays, timeZone }: { era: StoryEra; maxWeekPlays: number; timeZone: string }) {
  const weeks = era.weeks.length;
  return (
    <section
      id={`era-${era.id}`}
      data-theme={JSON.stringify(era.theme)}
      aria-labelledby={`era-${era.id}-title`}
      className="mx-auto flex min-h-dvh max-w-7xl scroll-mt-4 flex-col justify-center gap-12 px-6 py-24 sm:px-10 lg:gap-16"
    >
      <header>
        <p className="text-soft mb-5 text-lg">
          <span className="text-ink wide font-semibold">{era.dateLabel}</span>
          {era.ongoing ? ", still going" : null}.{" "}
          <span className="tabular">
            {era.totalPlays.toLocaleString("en-US")} plays over {weeks} {weeks === 1 ? "week" : "weeks"}.
          </span>
        </p>
        <h2
          id={`era-${era.id}-title`}
          className="display era-title text-accent max-w-[14ch]"
          style={{ "--w": titleWidth(weeks) } as CSSProperties}
        >
          {era.phrase}
        </h2>
      </header>

      <div className="grid gap-14 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-20">
        <div className="flex flex-col gap-12">
          {era.blurb ? <p className="max-w-[40ch] text-[1.375rem] leading-[1.45]">{era.blurb}</p> : null}

          <div className="grid gap-10 sm:grid-cols-2">
            <Ranked label="Most played artists" items={era.artists.map((a) => ({ key: a.id, name: a.name, plays: Math.round(a.plays) }))} />
            <Ranked
              label="Most played songs"
              items={era.tracks.map((t) => ({ key: t.id, name: t.name, sub: t.artist, plays: t.plays }))}
            />
          </div>

          <WeeklyChart weeks={era.weeks} max={maxWeekPlays} />

          {era.discoveries.length ? (
            <ul className="space-y-3">
              {era.discoveries.map((d) => (
                <li key={d.artistName} className="border-accent border-l-4 pl-4">
                  <span className="text-soft">{longDate(localYmd(d.playedAt, timeZone))}:</span> the day you first played{" "}
                  <span className="wide font-semibold">{d.artistName}</span>.{" "}
                  {d.ledToEraId === era.id ? (
                    "They went on to define this era."
                  ) : (
                    <>
                      They went on to define{" "}
                      <a href={`#era-${d.ledToEraId}`} className="underline decoration-2 underline-offset-4">
                        {d.ledToLabel}
                      </a>
                      .
                    </>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="order-first lg:sticky lg:top-12 lg:order-none lg:self-start">
          {era.covers.length || era.firstSong ? (
            <Record
              covers={era.covers}
              firstSong={era.firstSong}
              when={era.firstSong ? dateTime(era.firstSong.playedAt, timeZone) : null}
              vinyl={vinyl(era.theme)}
            />
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** The bridge between two chapters: the written transition and the artists who carried over. */
export function EraTransition({ era }: { era: StoryEra }) {
  if (!era.transition && era.sharedWithNext.length === 0) return null;
  return (
    <div className="mx-auto max-w-7xl px-6 py-20 sm:px-10">
      {era.transition ? (
        <p className="display max-w-[24ch] text-[clamp(1.75rem,3.5vw,2.75rem)] leading-[1.02] font-bold" style={{ "--w": 100 } as CSSProperties}>
          {era.transition}
        </p>
      ) : null}
      {era.sharedWithNext.length ? (
        <p className="text-soft mt-4 text-lg">Carried over: {era.sharedWithNext.join(", ")}</p>
      ) : null}
    </div>
  );
}
