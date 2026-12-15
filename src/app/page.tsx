import { Suspense, type CSSProperties } from "react";
import { Shell, SignIn, SiteHeader } from "@/components/Chrome";
import { EraChapter, EraTransition } from "@/components/EraChapter";
import { EraStrip } from "@/components/EraStrip";
import { PlayerProvider } from "@/components/Player";
import { ThemeScroller } from "@/components/ThemeScroller";
import { isSignedIn } from "@/lib/auth";
import { DEFAULT_THEME } from "@/lib/color";
import { eraTimeZone } from "@/lib/eras/rebuild";
import { localYmd, longDate } from "@/lib/format";
import { loadStory } from "@/lib/story";

export default function Page() {
  return (
    <Suspense fallback={<Shell />}>
      <Gate />
    </Suspense>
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
        <h1 className="display text-accent text-[clamp(3.5rem,11vw,9rem)]" style={{ "--w": 150 } as CSSProperties}>
          No eras yet
        </h1>
        <p className="mt-8 max-w-[44ch] text-xl">
          {story.totalPlays
            ? `${story.totalPlays} plays saved so far. Your first era appears after the next nightly rebuild, or run pnpm eras:rebuild.`
            : "No plays saved yet. Play something on Spotify; it's collected every 20 minutes."}
        </p>
      </Shell>
    );
  }

  const n = story.eras.length;
  const since = story.firstPlayAt ? longDate(localYmd(story.firstPlayAt, tz)) : null;
  return (
    <PlayerProvider>
      <ThemeScroller initial={story.eras[0].theme ?? DEFAULT_THEME}>
        <header data-theme={JSON.stringify(story.eras[0].theme)} className="mx-auto max-w-7xl px-6 pt-8 sm:px-10">
          <SiteHeader current="/" />
          <h1
            className="display mt-20 max-w-[30ch] text-[clamp(2rem,4.6vw,3.75rem)] font-bold"
            style={{ "--w": 112 } as CSSProperties}
          >
            <span className="tabular">{story.totalPlays.toLocaleString("en-US")}</span> plays
            {since ? (
              <>
                {" "}
                since <span className="whitespace-nowrap">{since}</span>
              </>
            ) : null}
            , in {n} {n === 1 ? "era" : "eras"}.
          </h1>
          <div className="mt-10">
            <EraStrip eras={story.eras} />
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
