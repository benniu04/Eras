import type { Metadata } from "next";
import { Suspense, type CSSProperties } from "react";
import { Shell, SignIn, SiteHeader } from "@/components/Chrome";
import { HourChart } from "@/components/HourChart";
import { ThemeScroller } from "@/components/ThemeScroller";
import { isSignedIn } from "@/lib/auth";
import { DEFAULT_THEME, type Theme } from "@/lib/color";
import { describeShift, type WindowSummary } from "@/lib/compare";
import { loadComparison } from "@/lib/compare-data";
import { eraTimeZone } from "@/lib/eras/rebuild";
import { localYmd, longDate, shortDate } from "@/lib/format";
import type { StoryEra } from "@/lib/story";

export const metadata: Metadata = { title: "Eras: now vs. a year ago" };

export default function Page() {
  return (
    <Suspense fallback={<Shell />}>
      <Gate />
    </Suspense>
  );
}

async function Gate() {
  if (!(await isSignedIn())) return <SignIn />;
  return <Compare />;
}

const themeVars = (t: Theme) => ({ "--bg": t.bg, "--ink": t.ink, "--soft": t.soft, "--accent": t.accent }) as CSSProperties;

function range(w: WindowSummary) {
  const sameYear = w.start.slice(0, 4) === w.end.slice(0, 4);
  return `${sameYear ? shortDate(w.start) : longDate(w.start)} to ${longDate(w.end)}`;
}

/** A chip painted in an era's own colors, so the two periods can be seen side by side. */
function EraSwatch({ era, empty }: { era: StoryEra | null; empty: string }) {
  if (!era) {
    return <div className="border-soft/40 text-soft rounded-[3px] border border-dashed p-5 text-sm">{empty}</div>;
  }
  return (
    <a
      href={`/#era-${era.id}`}
      style={themeVars(era.theme)}
      className="bg-bg text-ink block overflow-hidden rounded-[3px] outline outline-1 -outline-offset-1 outline-white/10"
    >
      <div className="p-5">
        <p className="text-soft text-sm">{era.dateLabel}</p>
        <p className="era-title mt-1 text-3xl">{era.phrase}</p>
      </div>
      <div className="bg-accent h-2" />
    </a>
  );
}

function Column({
  label,
  w,
  era,
  hoursMax,
  names,
}: {
  label: string;
  w: WindowSummary;
  era: StoryEra | null;
  hoursMax: number;
  names: Map<string, string>;
}) {
  const topArtists = Object.entries(w.artists)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  return (
    <section aria-label={label} className="flex flex-col gap-6">
      <div>
        <h2 className="text-2xl font-semibold">{label}</h2>
        <p className="text-soft mt-1">
          {range(w)}. <span className="tabular">{Math.round(w.plays).toLocaleString("en-US")}</span> plays.
        </p>
      </div>
      <EraSwatch era={era} empty="No era covers these weeks." />
      {w.plays > 0 ? (
        <>
          <HourChart hours={w.hours} max={hoursMax} caption={`${label}: plays by hour of day`} />
          <ol className="space-y-1.5">
            {topArtists.map(([id, plays]) => (
              <li key={id} className="flex items-baseline justify-between gap-4">
                <span className="truncate">{names.get(id) ?? "Unknown artist"}</span>
                <span className="text-soft tabular text-sm">{Math.round(plays)}</span>
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </section>
  );
}

function ArtistList({ title, items }: { title: string; items: { name: string; detail: string }[] }) {
  return (
    <div>
      <h3 className="text-soft mb-3 text-sm">{title}</h3>
      {items.length ? (
        <ul className="space-y-1.5">
          {items.map((it) => (
            <li key={it.name} className="flex items-baseline justify-between gap-4">
              <span className="truncate">{it.name}</span>
              <span className="text-soft tabular shrink-0 text-sm">{it.detail}</span>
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
  const tz = eraTimeZone();
  const name = (id: string) => names.get(id) ?? "Unknown artist";
  const hoursMax = Math.max(1, ...c.now.hours, ...c.then.hours);
  const theme = nowEra?.theme ?? DEFAULT_THEME;
  const shift = describeShift(c.hourShift, c.now.centerHour);

  return (
    <ThemeScroller initial={theme}>
      <main className="mx-auto flex max-w-6xl flex-col gap-16 px-6 py-10 sm:px-10">
        <SiteHeader current="/compare" />

        <header>
          <h1 className="era-title text-[clamp(2.6rem,8vw,6.5rem)]">Now vs. a year ago</h1>
          <p className="text-soft mt-4 max-w-[60ch] text-lg">
            The last eight weeks against the same eight weeks one year earlier.
          </p>
        </header>

        {c.similarity != null ? (
          <div className="max-w-[44ch]">
            <p className="era-title tabular text-[clamp(5rem,16vw,12rem)]">{Math.round(c.similarity * 100)}%</p>
            <p className="mt-2 text-xl">
              of your listening overlaps with a year ago. 100% would mean the same artists in the same amounts.
            </p>
            {shift ? <p className="text-soft mt-4 text-lg">{shift}</p> : null}
          </div>
        ) : (
          <div className="max-w-[52ch]">
            <p className="text-2xl leading-snug">Nothing saved from a year ago yet, so there&apos;s nothing to compare.</p>
            <p className="text-soft mt-3 text-lg">
              {firstPlayAt ? `Your saved history starts ${longDate(localYmd(firstPlayAt, tz))}. ` : ""}
              Importing your Spotify Extended Streaming History fills in earlier years.
            </p>
          </div>
        )}

        <div className="grid gap-12 md:grid-cols-2">
          <Column label="Now" w={c.now} era={nowEra} hoursMax={hoursMax} names={names} />
          <Column label="A year ago" w={c.then} era={thenEra} hoursMax={hoursMax} names={names} />
        </div>

        {c.similarity != null ? (
          <div className="grid gap-10 pb-16 sm:grid-cols-3">
            <ArtistList
              title="Still with you (plays then, now)"
              items={c.kept.slice(0, 8).map((k) => ({ name: name(k.id), detail: `${Math.round(k.then)}, ${Math.round(k.now)}` }))}
            />
            <ArtistList
              title="New since then"
              items={c.gained.slice(0, 8).map((g) => ({ name: name(g.id), detail: String(Math.round(g.plays)) }))}
            />
            <ArtistList
              title="Not played lately"
              items={c.lost.slice(0, 8).map((l) => ({ name: name(l.id), detail: String(Math.round(l.plays)) }))}
            />
          </div>
        ) : null}
      </main>
    </ThemeScroller>
  );
}
