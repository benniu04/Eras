import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { SignIn, SiteHeader } from "@/components/Chrome";
import { HourChart } from "@/components/HourChart";
import { OverlapDiscs } from "@/components/OverlapDiscs";
import { PageTransition } from "@/components/PageTransition";
import { ThemeScroller } from "@/components/ThemeScroller";
import { isSignedIn } from "@/lib/auth";
import { DEFAULT_THEME, type Theme } from "@/lib/color";
import { describeShift, type WindowSummary } from "@/lib/compare";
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

function range(w: WindowSummary) {
  const sameYear = w.start.slice(0, 4) === w.end.slice(0, 4);
  return `${sameYear ? shortDate(w.start) : longDate(w.start)} to ${longDate(w.end)}`;
}

/** A chip painted in an era's own colors, so the two periods can be seen side by side. */
function EraSwatch({ era, empty }: { era: StoryEra | null; empty: string }) {
  if (!era) {
    return <div className="border-line text-soft rounded-lg border border-dashed p-5">{empty}</div>;
  }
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
        <h2 className="display text-[2rem]" style={{ "--w": 110 } as CSSProperties}>
          {label}
        </h2>
        <p className="text-soft mt-2">
          {range(w)}. <span className="tabular">{Math.round(w.plays).toLocaleString("en-US")}</span> plays.
        </p>
      </div>
      <EraSwatch era={era} empty="No era covers these weeks." />
      {w.plays > 0 ? (
        <>
          <HourChart hours={w.hours} max={hoursMax} caption={`${label}: plays by hour of day`} />
          <ol className="divide-line divide-y">
            {topArtists.map(([id, plays], i) => (
              <li key={id} className="flex items-baseline gap-4 py-2">
                <span className={`tabular w-4 shrink-0 text-[0.9375rem] ${i === 0 ? "text-accent" : "text-soft"}`}>{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{names.get(id) ?? "Unknown artist"}</span>
                <span className="text-soft tabular text-[0.9375rem]">{Math.round(plays)}</span>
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
      <h3 className="text-soft mb-4 text-[0.9375rem]">
        {title}
      </h3>
      {items.length ? (
        <ul className="divide-line divide-y">
          {items.map((it) => (
            <li key={it.name} className="flex items-baseline justify-between gap-4 py-2">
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
  const tz = eraTimeZone();
  const name = (id: string) => names.get(id) ?? "Unknown artist";
  const hoursMax = Math.max(1, ...c.now.hours, ...c.then.hours);
  const theme = nowEra?.theme ?? DEFAULT_THEME;
  const shift = describeShift(c.hourShift, c.now.centerHour);

  return (
    <ThemeScroller initial={theme}>
      <main className="mx-auto flex max-w-7xl flex-col gap-20 px-6 pt-8 pb-24 sm:px-10">
        <SiteHeader current="/compare" />

        <header>
          <h1 className="display text-[clamp(3rem,8vw,6.5rem)]" style={{ "--w": 115 } as CSSProperties}>
            Now vs. a year ago
          </h1>
          <p className="text-soft mt-6 max-w-[48ch] text-xl">The last eight weeks against the same eight weeks one year earlier.</p>
        </header>

        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-20">
          <figure>
            <OverlapDiscs
              now={{ theme, label: "Now" }}
              then={c.similarity != null ? { theme: thenEra?.theme ?? DEFAULT_THEME, label: "A year ago" } : null}
              similarity={c.similarity}
            />
            <figcaption className="text-soft mt-4 text-[0.9375rem]">
              A year ago on the left, now on the right.
              {c.similarity != null ? " They overlap as much as your listening does." : null}
            </figcaption>
          </figure>

          {c.similarity != null ? (
            <div>
              <p className="display text-[clamp(2.25rem,4.5vw,3.5rem)] leading-[1.02]" style={{ "--w": 100 } as CSSProperties}>
                <span className="text-accent tabular">{Math.round(c.similarity * 100)}%</span> of your listening overlaps with a
                year ago.
              </p>
              <p className="text-soft mt-5 max-w-[46ch] text-lg">100% would mean the same artists in the same amounts.</p>
              {shift ? <p className="text-soft mt-3 max-w-[46ch] text-lg">{shift}</p> : null}
            </div>
          ) : (
            <div>
              <p className="display text-[clamp(2rem,4vw,3rem)] leading-[1.02]" style={{ "--w": 100 } as CSSProperties}>
                Nothing saved from a year ago yet.
              </p>
              <p className="text-soft mt-5 max-w-[46ch] text-lg">
                {firstPlayAt ? `Your saved history starts ${longDate(localYmd(firstPlayAt, tz))}. ` : ""}
                Import your Spotify Extended Streaming History to fill in earlier years, and this page compares the two.
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-16 md:grid-cols-2">
          <Column label="Now" w={c.now} era={nowEra} hoursMax={hoursMax} names={names} />
          <Column label="A year ago" w={c.then} era={thenEra} hoursMax={hoursMax} names={names} />
        </div>

        {c.similarity != null ? (
          <div className="grid grid-cols-1 gap-12 sm:grid-cols-3">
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
