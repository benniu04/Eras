import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { SignIn, SiteHeader } from "@/components/Chrome";
import { CoverGrid } from "@/components/CoverGrid";
import { DayHourGrid } from "@/components/DayHourGrid";
import { OverlapDiscs } from "@/components/OverlapDiscs";
import { PageTransition } from "@/components/PageTransition";
import { ThemeScroller } from "@/components/ThemeScroller";
import { isSignedIn } from "@/lib/auth";
import { DEFAULT_THEME, type Theme } from "@/lib/color";
import { describeShift, topArtists, type WindowSummary } from "@/lib/compare";
import { loadComparison } from "@/lib/compare-data";
import { eraTimeZone } from "@/lib/eras/rebuild";
import { localYmd, longDate, shortDate } from "@/lib/format";
import type { StoryEra } from "@/lib/story";

export const metadata: Metadata = { title: "Eras: now vs. a year ago" };

// Navigations wait for the page instead of showing an empty fallback (see PageTransition).
export const instant = false;

export default function Page() {
  return (
    <PageTransition>
      <Gate />
    </PageTransition>
  );
}

async function Gate() {
  if (!(await isSignedIn())) return <SignIn />;
  return <Compare />;
}

const themeVars = (t: Theme) => ({ "--bg": t.bg, "--ink": t.ink, "--soft": t.soft, "--accent": t.accent }) as CSSProperties;

/** A window's first date, or your first saved play's if that falls inside it. */
function rangeStart(w: WindowSummary, firstDay: string | null) {
  return firstDay && firstDay > w.start && firstDay <= w.end ? firstDay : w.start;
}

/** The dates a window covers, starting from your first saved play if that falls inside it. */
function range(w: WindowSummary, firstDay: string | null) {
  const start = rangeStart(w, firstDay);
  if (start === w.end) return longDate(start);
  const sameYear = start.slice(0, 4) === w.end.slice(0, 4);
  return `${sameYear ? shortDate(start) : longDate(start)} to ${longDate(w.end)}`;
}

/** Split credit can leave an artist with a fraction of a play, which shouldn't read as 0. */
const playCount = (n: number) => Math.max(1, Math.round(n)).toLocaleString("en-US");

const count = (n: number, noun: string) => `${n.toLocaleString("en-US")} ${noun}${n === 1 ? "" : "s"}`;

/** A chip painted in an era's own colors, so the two periods can be seen side by side. */
function EraSwatch({ era }: { era: StoryEra }) {
  return (
    <Link
      href={`/#era-${era.id}`}
      style={themeVars(era.theme)}
      className="border-line text-ink flex items-stretch gap-4 overflow-hidden rounded-lg border p-3 transition-colors hover:border-white/30"
    >
      {era.covers[0] ? (
        <Image src={era.covers[0].imageUrl} alt="" width={80} height={80} className="size-16 shrink-0 rounded-sm object-cover" />
      ) : null}
      <div className="flex min-w-0 flex-col justify-center">
        <p className="text-accent text-[0.9375rem]">{era.dateLabel}</p>
        <p className="display mt-1 text-[1.5rem]" style={{ "--w": 100 } as CSSProperties}>
          {era.phrase}
        </p>
      </div>
    </Link>
  );
}

function Ranked({ title, items }: { title: string; items: { id: string; name: string; sub?: string; plays: number }[] }) {
  return (
    <div className="min-w-0">
      <h3 className="text-soft mb-4 text-[0.9375rem]">{title}</h3>
      <ol className="divide-line divide-y">
        {items.map((it, i) => (
          <li key={it.id} className="flex items-baseline gap-4 py-2">
            <span className={`tabular w-4 shrink-0 text-[0.9375rem] ${i === 0 ? "text-accent" : "text-soft"}`}>{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{it.name}</span>
              {it.sub ? <span className="text-soft block truncate text-[0.9375rem]">{it.sub}</span> : null}
            </span>
            <span className="text-soft tabular shrink-0 text-[0.9375rem]">{playCount(it.plays)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * One period. Alone it takes the whole page. Paired, its six rows are a subgrid, so the two
 * periods' covers, lists and charts line up even when one is shorter.
 */
function Period({
  label,
  w,
  era,
  hoursMax,
  names,
  firstDay,
  paired,
}: {
  label: string;
  w: WindowSummary;
  era: StoryEra | null;
  hoursMax: number;
  names: Map<string, string>;
  firstDay: string | null;
  paired: boolean;
}) {
  const name = (id: string) => names.get(id) ?? "Unknown artist";
  const songs = w.songs.slice(0, 5).map((t) => ({ ...t, sub: t.artistId ? name(t.artistId) : undefined }));
  const artists = topArtists(w.artists, 5).map((a) => ({ ...a, name: name(a.id) }));
  return (
    <section
      aria-label={label}
      className={`grid grid-cols-1 content-start gap-10 ${paired ? "md:row-span-6 md:grid-rows-subgrid" : "md:grid-cols-2 md:gap-x-16"}`}
    >
      <div className={paired ? undefined : "md:col-span-2"}>
        <h2 className="display text-[2rem]" style={{ "--w": 110 } as CSSProperties}>
          {label}
        </h2>
        <p className="text-soft mt-2">
          {range(w, firstDay)}. <span className="tabular">{count(w.plays, "play")}</span>.
        </p>
        <p className="text-soft tabular">
          {count(w.songs.length, "song")}, {count(w.albums.length, "album")}, {count(Object.keys(w.artists).length, "artist")}.
        </p>
      </div>
      {era ? (
        <div className={paired ? undefined : "md:col-span-2"}>
          <EraSwatch era={era} />
        </div>
      ) : paired ? (
        <div className="max-md:hidden" />
      ) : null}
      <div className={paired ? undefined : "md:col-span-2"}>
        <CoverGrid albums={w.albums} wide={!paired} />
      </div>
      <Ranked title="Top songs" items={songs} />
      <Ranked title="Top artists" items={artists} />
      <div className={paired ? undefined : "md:col-span-2"}>
        <h3 className="text-soft mb-4 text-[0.9375rem]">Plays by day and time of day</h3>
        <DayHourGrid
          days={w.days.filter((d) => d.ymd >= rangeStart(w, firstDay))}
          max={hoursMax}
          caption={`${label}: plays by date and hour of day`}
        />
      </div>
    </section>
  );
}

function ArtistList({ title, items }: { title: string; items: { id: string; name: string; detail: string }[] }) {
  return (
    <div>
      <h3 className="text-soft mb-4 text-[0.9375rem]">
        {title}
      </h3>
      {items.length ? (
        <ul className="divide-line divide-y">
          {items.map((it) => (
            <li key={it.id} className="flex items-baseline justify-between gap-4 py-2">
              <span className="truncate">{it.name}</span>
              <span className="text-soft tabular shrink-0 text-[0.9375rem]">{it.detail}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-soft">Nobody.</p>
      )}
    </div>
  );
}

async function Compare() {
  const { comparison: c, names, nowEra, thenEra, firstPlayAt } = await loadComparison();
  const firstDay = firstPlayAt ? localYmd(firstPlayAt, eraTimeZone()) : null;
  const name = (id: string) => names.get(id) ?? "Unknown artist";
  const hoursMax = Math.max(1, ...[...c.now.days, ...c.then.days].flatMap((d) => d.hours));
  const theme = nowEra?.theme ?? DEFAULT_THEME;
  const shift = describeShift(c.hourShift, c.now.centerHour);
  const paired = c.now.plays > 0 && c.then.plays > 0;
  const percent = c.overlap == null ? null : c.overlap > 0 && c.overlap < 0.005 ? "<1" : String(Math.round(c.overlap * 100));
  const beforeHistory = !firstDay || firstDay > c.then.end;

  return (
    <ThemeScroller initial={theme}>
      <main className="mx-auto flex max-w-7xl flex-col gap-20 px-6 pt-8 pb-24 sm:px-10">
        <SiteHeader current="/compare" />

        <header>
          <h1 className="display text-[clamp(3rem,8vw,6.5rem)]" style={{ "--w": 115 } as CSSProperties}>
            Now vs. a year ago
          </h1>
          <p className="text-soft mt-6 max-w-[48ch] text-xl">The last eight weeks, through today, against the same stretch a year earlier.</p>
        </header>

        {c.overlap != null ? (
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-20">
            <figure>
              <OverlapDiscs now={{ theme }} then={{ theme: thenEra?.theme ?? DEFAULT_THEME }} overlap={c.overlap} />
              <figcaption className="text-soft mt-4 text-[0.9375rem]">
                A year ago on the left, now on the right. They overlap as much as your listening does.
              </figcaption>
            </figure>
            <div>
              <p className="display text-[clamp(2.25rem,4.5vw,3.5rem)] leading-[1.02]" style={{ "--w": 100 } as CSSProperties}>
                <span className="text-accent tabular">{percent}%</span> of your listening is shared with a year ago.
              </p>
              <p className="text-soft mt-5 max-w-[46ch] text-lg">100% would mean the same artists in the same amounts.</p>
              {shift ? <p className="text-soft mt-3 max-w-[46ch] text-lg">{shift}</p> : null}
            </div>
          </div>
        ) : null}

        {paired ? (
          <div className="grid grid-cols-1 gap-x-16 gap-y-20 md:grid-cols-2 md:gap-y-10">
            <Period label="Now" w={c.now} era={nowEra} hoursMax={hoursMax} names={names} firstDay={firstDay} paired />
            <Period label="A year ago" w={c.then} era={thenEra} hoursMax={hoursMax} names={names} firstDay={firstDay} paired />
          </div>
        ) : (
          <>
            {c.now.plays ? (
              <Period label="Now" w={c.now} era={nowEra} hoursMax={hoursMax} names={names} firstDay={firstDay} paired={false} />
            ) : (
              <p className="text-soft text-lg">Nothing played in the last eight weeks.</p>
            )}
            {c.then.plays ? (
              <Period label="A year ago" w={c.then} era={thenEra} hoursMax={hoursMax} names={names} firstDay={firstDay} paired={false} />
            ) : (
              <section className="border-line border-t pt-10">
                <h2 className="display text-[2rem]" style={{ "--w": 110 } as CSSProperties}>
                  A year ago
                </h2>
                <p className="text-soft mt-2 max-w-[52ch]">
                  {beforeHistory
                    ? "This fills in when you import your Spotify Extended Streaming History."
                    : "Nothing played in these weeks a year ago."}
                </p>
              </section>
            )}
          </>
        )}

        {c.overlap != null ? (
          <div className="grid grid-cols-1 gap-12 sm:grid-cols-3">
            <ArtistList
              title="Still with you (plays then, now)"
              items={c.kept.map((k) => ({ id: k.id, name: name(k.id), detail: `${playCount(k.then)}, ${playCount(k.now)}` }))}
            />
            <ArtistList title="Back or new" items={c.gained.map((g) => ({ id: g.id, name: name(g.id), detail: playCount(g.plays) }))} />
            <ArtistList title="Not played lately" items={c.lost.map((l) => ({ id: l.id, name: name(l.id), detail: playCount(l.plays) }))} />
          </div>
        ) : null}
      </main>
    </ThemeScroller>
  );
}
