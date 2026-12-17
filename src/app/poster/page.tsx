import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignIn } from "@/components/Chrome";
import { PageTransition } from "@/components/PageTransition";
import { YearPoster } from "@/components/YearPoster";
import { isSignedIn } from "@/lib/auth";
import { loadStory } from "@/lib/story";

export const metadata: Metadata = { title: "Eras: year poster" };

// Navigations wait for the page instead of showing an empty fallback (see PageTransition).
export const instant = false;

/** The poster for the year of your latest era, shown here: a redirect would load it twice. */
export default function Page() {
  return (
    <PageTransition>
      <Latest />
    </PageTransition>
  );
}

async function Latest() {
  if (!(await isSignedIn())) return <SignIn />;
  const { eras } = await loadStory();
  const last = eras.at(-1);
  if (!last) redirect("/");
  // A week belongs to the year of its Monday (see posterYear), so take the year from the
  // last week's start. endDate is a Sunday and can fall in the next year.
  const lastWeek = last.weeks.at(-1)?.weekStart ?? last.startDate;
  return <YearPoster eras={eras} year={Number(lastWeek.slice(0, 4))} />;
}
