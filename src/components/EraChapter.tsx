import Image from "next/image";
import { dateTime, localYmd, longDate } from "@/lib/format";
import type { StoryEra } from "@/lib/story";
import { FirstSong } from "./FirstSong";
import { WeeklyChart } from "./WeeklyChart";

function Mosaic({ covers }: { covers: StoryEra["covers"] }) {
  // A full 3×3 when there are nine covers; otherwise the largest square that fits.
  const side = covers.length >= 9 ? 3 : covers.length >= 4 ? 2 : 1;
  const shown = covers.slice(0, side * side);
  if (shown.length === 0) return null;
  return (
    <div
      className="grid aspect-square w-full gap-[2px] overflow-hidden rounded-[3px]"
      style={{ gridTemplateColumns: `repeat(${side}, minmax(0, 1fr))` }}
    >
      {shown.map((c, i) => (
        <div key={c.id} className="relative aspect-square">
          <Image
            src={c.imageUrl}
            alt={c.name}
            fill
            sizes={`(min-width: 1024px) ${Math.round(480 / side)}px, ${Math.round(100 / side)}vw`}
            className="object-cover"
            priority={i < side}
          />
        </div>
      ))}
    </div>
  );
}

function Ranked({ label, items }: { label: string; items: { key: string; name: string; sub?: string | null; plays: number }[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="text-soft mb-3 text-sm">{label}</h3>
      <ol className="space-y-1.5">
        {items.map((it) => (
          <li key={it.key} className="flex items-baseline justify-between gap-4">
            <span className="min-w-0 truncate">
              {it.name}
              {it.sub ? <span className="text-soft"> by {it.sub}</span> : null}
            </span>
            <span className="text-soft tabular shrink-0 text-sm">{it.plays}</span>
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
      className="mx-auto grid min-h-dvh max-w-6xl scroll-mt-8 content-center gap-12 px-6 py-24 sm:px-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16"
    >
      <div className="flex flex-col gap-10">
        <header>
          <p className="text-soft mb-4 text-base">
            {era.dateLabel}
            {era.ongoing ? ", still going" : null}.{" "}
            <span className="tabular">
              {era.totalPlays} plays over {weeks} {weeks === 1 ? "week" : "weeks"}.
            </span>
          </p>
          <h2 id={`era-${era.id}-title`} className="era-title text-[clamp(2.6rem,9vw,7.5rem)]">
            {era.phrase}
          </h2>
          {era.blurb ? <p className="mt-6 max-w-[52ch] text-xl leading-relaxed">{era.blurb}</p> : null}
        </header>

        <div className="grid gap-8 sm:grid-cols-2">
          <Ranked label="Most played artists" items={era.artists.map((a) => ({ key: a.id, name: a.name, plays: Math.round(a.plays) }))} />
          <Ranked
            label="Most played songs"
            items={era.tracks.map((t) => ({ key: t.id, name: t.name, sub: t.artist, plays: t.plays }))}
          />
        </div>

        <WeeklyChart weeks={era.weeks} max={maxWeekPlays} />

        {era.firstSong ? (
          <FirstSong
            trackId={era.firstSong.trackId}
            name={era.firstSong.name}
            artist={era.firstSong.artist}
            when={dateTime(era.firstSong.playedAt, timeZone)}
            imageUrl={era.firstSong.imageUrl}
            previewUrl={era.firstSong.previewUrl}
          />
        ) : null}

        {era.discoveries.length ? (
          <ul className="space-y-2">
            {era.discoveries.map((d) => (
              <li key={d.artistName} className="border-accent border-l-2 pl-4">
                <span className="text-soft">{longDate(localYmd(d.playedAt, timeZone))}:</span> the day you first played{" "}
                {d.artistName}.{" "}
                {d.ledToEraId === era.id ? (
                  "They went on to define this era."
                ) : (
                  <>
                    They went on to define{" "}
                    <a href={`#era-${d.ledToEraId}`} className="underline underline-offset-2">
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

      <div className="lg:sticky lg:top-24 lg:self-start">
        <Mosaic covers={era.covers} />
      </div>
    </section>
  );
}

/** The bridge between two chapters: the written transition and the artists who carried over. */
export function EraTransition({ era }: { era: StoryEra }) {
  if (!era.transition && era.sharedWithNext.length === 0) return null;
  return (
    <div className="mx-auto max-w-6xl px-6 py-16 sm:px-10">
      {era.transition ? <p className="max-w-[40ch] text-2xl leading-snug">{era.transition}</p> : null}
      {era.sharedWithNext.length ? (
        <p className="text-soft mt-3">Carried over: {era.sharedWithNext.join(", ")}</p>
      ) : null}
    </div>
  );
}
