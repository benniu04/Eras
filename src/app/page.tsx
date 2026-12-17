import type { CSSProperties } from "react";
import { Shell, SignIn, SiteHeader } from "@/components/Chrome";
import { EraChapter, EraTransition } from "@/components/EraChapter";
import { EraStrip } from "@/components/EraStrip";
import { Grooves } from "@/components/Grooves";
import { PageTransition } from "@/components/PageTransition";
import { PlayerProvider } from "@/components/Player";
import { ThemeScroller } from "@/components/ThemeScroller";
import { isSignedIn } from "@/lib/auth";
import { DEFAULT_THEME } from "@/lib/color";
import { eraTimeZone } from "@/lib/eras/rebuild";
import { localYmd, longDate } from "@/lib/format";
import { loadStory } from "@/lib/story";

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
  return <Story />;
}

async function Story() {
  const story = await loadStory();
  const tz = eraTimeZone();

  if (story.eras.length === 0) {
    return (
      <Shell>
        <h1 className="display text-[clamp(3.5rem,11vw,9rem)]" style={{ "--w": 125 } as CSSProperties}>
          No eras yet
        </h1>
        <p className="text-soft mt-8 max-w-[44ch] text-xl">
          {story.totalPlays
            ? `${story.totalPlays} plays saved so far. Your first era appears after the next nightly rebuild, or run pnpm eras:rebuild.`
            : "No plays saved yet. Play something on Spotify; it's collected every 20 minutes."}
        </p>
      </Shell>
    );
  }

  const n = story.eras.length;
  const latest = story.eras.at(-1)!;
  const since = story.firstPlayAt ? longDate(localYmd(story.firstPlayAt, tz)) : null;
  return (
    <PlayerProvider>
      <ThemeScroller initial={story.eras[0].theme ?? DEFAULT_THEME}>
        {/* The opening screen: a record's grooves, lit in the current era's color wherever the cursor drags. */}
        <header data-theme={JSON.stringify(story.eras[0].theme)} className="relative min-h-dvh overflow-hidden">
          <Grooves accent={latest.theme.accent} className="absolute inset-0 size-full" />
          <div className="relative mx-auto flex min-h-dvh max-w-7xl flex-col px-6 pt-8 pb-12 sm:px-10">
            <SiteHeader current="/" />
            <div className="mt-auto pt-24">
              <h1 className="display max-w-[16ch] text-[clamp(2.75rem,6.5vw,5.5rem)]" style={{ "--w": 110 } as CSSProperties}>
                <span className="tabular">{story.totalPlays.toLocaleString("en-US")}</span> plays
                {since ? (
                  <>
                    {" "}
                    since <span className="whitespace-nowrap">{since}</span>
                  </>
                ) : null}
                , in {n} {n === 1 ? "era" : "eras"}.
              </h1>
              <p className="text-soft mt-6">
                {latest.ongoing ? "Now" : "Most recently"}: <span className="text-ink">{latest.phrase}</span>
              </p>
              <div className="mt-12 max-w-3xl">
                <EraStrip eras={story.eras} />
              </div>
            </div>
          </div>
        </header>

        <main>
          {story.eras.map((era) => (
            <div key={era.id}>
              <EraChapter era={era} maxWeekPlays={story.maxWeekPlays} timeZone={tz} />
              <EraTransition era={era} />
            </div>
          ))}
        </main>
      </ThemeScroller>
    </PlayerProvider>
  );
}
