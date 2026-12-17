import type { CSSProperties } from "react";
import { vinyl } from "@/lib/color";
import { dateTime, localYmd, longDate } from "@/lib/format";
import type { StoryEra } from "@/lib/story";
import { PlaylistButton } from "./PlaylistButton";
import { Record } from "./Record";
import { WeeklyChart } from "./WeeklyChart";

/**
 * Title width from era length: one week sets at the narrowest the face goes (75), twelve
 * weeks or more at the widest (125). Long eras look settled; short ones look like flings.
 */
export function titleWidth(weeks: number): number {
  return Math.round(Math.min(125, Math.max(75, 71 + weeks * 4.5)));
}

function Ranked({ label, items }: { label: string; items: { key: string; name: string; sub?: string | null; plays: number }[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="text-soft mb-4 text-[0.9375rem]">{label}</h3>
      <ol className="divide-line divide-y">
        {items.map((it, i) => (
          <li key={it.key} className="flex items-baseline gap-4 py-2">
            <span className={`tabular w-4 shrink-0 text-[0.9375rem] ${i === 0 ? "text-accent" : "text-soft"}`}>{i + 1}</span>
            <span className="min-w-0 flex-1 truncate">
              {it.name}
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
      className="border-line mx-auto flex max-w-7xl scroll-mt-4 flex-col gap-14 border-t px-6 py-24 sm:px-10 lg:gap-20 lg:py-32"
    >
      <header>
        <p className="text-soft mb-6">
          <span className="text-accent">{era.dateLabel}</span>
          {era.ongoing ? ", still going" : null}.{" "}
          <span className="tabular">
            {era.totalPlays.toLocaleString("en-US")} plays over {weeks} {weeks === 1 ? "week" : "weeks"}.
          </span>
        </p>
        <h2
          id={`era-${era.id}-title`}
          className="display era-title max-w-[15ch]"
          style={{ "--w": titleWidth(weeks) } as CSSProperties}
        >
          {era.phrase}
        </h2>
      </header>

      <div className="grid grid-cols-1 gap-16 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-24">
        <div className="flex flex-col gap-14">
          {era.blurb ? <p className="text-soft max-w-[42ch] text-[1.3125rem] leading-[1.5]">{era.blurb}</p> : null}

          <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 sm:gap-12">
            <Ranked label="Most played artists" items={era.artists.map((a) => ({ key: a.id, name: a.name, plays: Math.round(a.plays) }))} />
            <Ranked
              label="Most played songs"
              items={era.tracks.map((t) => ({ key: t.id, name: t.name, sub: t.artist, plays: t.plays }))}
            />
          </div>

          {era.tracks.length ? <PlaylistButton startDate={era.startDate} initial={era.playlist} /> : null}

          <WeeklyChart weeks={era.weeks} max={maxWeekPlays} />

          {era.discoveries.length ? (
            <ul className="space-y-3">
              {era.discoveries.map((d) => (
                <li key={d.artistName} className="text-soft">
                  <span className="bg-accent mr-3 inline-block size-1.5 -translate-y-0.5 rounded-full" aria-hidden="true" />
                  {longDate(localYmd(d.playedAt, timeZone))}: the day you first played{" "}
                  <span className="text-ink">{d.artistName}</span>.{" "}
                  {d.ledToEraId === era.id ? (
                    "They went on to define this era."
                  ) : (
                    <>
                      They went on to define{" "}
                      <a href={`#era-${d.ledToEraId}`} className="text-ink underline decoration-1 underline-offset-4">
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
    <div className="mx-auto max-w-7xl px-6 pb-24 sm:px-10">
      {era.transition ? <p className="max-w-[34ch] text-[clamp(1.375rem,2.4vw,1.75rem)] leading-snug">{era.transition}</p> : null}
      {era.sharedWithNext.length ? (
        <p className="text-soft mt-3">Carried over: {era.sharedWithNext.join(", ")}</p>
      ) : null}
    </div>
  );
}
