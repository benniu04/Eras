import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SignIn } from "@/components/Chrome";
import { PageTransition } from "@/components/PageTransition";
import { YearPoster } from "@/components/YearPoster";
import { isSignedIn } from "@/lib/auth";
import { loadStory } from "@/lib/story";

export const metadata: Metadata = { title: "Eras: year poster" };

// Navigations wait for the page instead of showing an empty fallback (see PageTransition).
export const instant = false;

export default async function Page({ params }: PageProps<"/poster/[year]">) {
  const { year } = await params;
  // Keyed, so switching years crossfades too.
  return (
    <PageTransition key={year}>
      <Gate year={year} />
    </PageTransition>
  );
}

async function Gate({ year }: { year: string }) {
  if (!(await isSignedIn())) return <SignIn />;
  if (!/^\d{4}$/.test(year)) notFound();
  const { eras } = await loadStory();
  return <YearPoster eras={eras} year={Number(year)} />;
}
