import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { SignIn, SiteHeader } from "@/components/Chrome";
import { PageTransition } from "@/components/PageTransition";
import { PlayerProvider } from "@/components/Player";
import { ThemeScroller } from "@/components/ThemeScroller";
import { WeekRecord } from "@/components/WeekRecord";
import { isSignedIn } from "@/lib/auth";
import { loadWeek } from "@/lib/week-data";

export const metadata: Metadata = { title: "Eras: this week" };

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
  return <Week />;
}

async function Week() {
  const { days, theme } = await loadWeek();
  const plays = days.reduce((n, d) => n + d.marks.length, 0);
  return (
    <PlayerProvider>
      <ThemeScroller initial={theme}>
        <main className="mx-auto flex max-w-7xl flex-col gap-12 px-6 pt-8 pb-24 sm:px-10">
          <SiteHeader current="/week" />
          <header>
            <h1 className="display text-[clamp(3rem,8vw,6.5rem)]" style={{ "--w": 115 } as CSSProperties}>
              This week
            </h1>
            <p className="text-soft mt-6 max-w-[48ch] text-xl">
              <span className="tabular">{plays}</span> {plays === 1 ? "play" : "plays"} in the last seven days. One
              groove per day, midnight to midnight around.
            </p>
          </header>
          <WeekRecord days={days} />
        </main>
      </ThemeScroller>
    </PlayerProvider>
  );
}
