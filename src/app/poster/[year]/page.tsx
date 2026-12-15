import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type CSSProperties } from "react";
import { Shell, SignIn, SiteHeader } from "@/components/Chrome";
import { PrintButton } from "@/components/PrintButton";
import { isSignedIn } from "@/lib/auth";
import { posterYear, type PosterBand } from "@/lib/poster";
import { loadStory } from "@/lib/story";

export const metadata: Metadata = { title: "Eras: year poster" };

export default function Page({ params }: PageProps<"/poster/[year]">) {
  return (
    <Suspense fallback={<Shell />}>
      <Gate params={params} />
    </Suspense>
  );
}

async function Gate({ params }: { params: PageProps<"/poster/[year]">["params"] }) {
  if (!(await isSignedIn())) return <SignIn />;
  const { year } = await params;
  if (!/^\d{4}$/.test(year)) notFound();
  return <Poster year={Number(year)} />;
}

/** Type and covers grow when a year has few eras, so a quiet year still fills the sheet. */
const SIZES = {
  lg: { phrase: "text-[9cqw]", meta: "text-[2cqw]", mosaic: "max-h-[42cqw]", side: 3 },
  md: { phrase: "text-[6cqw]", meta: "text-[1.7cqw]", mosaic: "max-h-[26cqw]", side: 2 },
  sm: { phrase: "text-[4cqw]", meta: "text-[1.5cqw]", mosaic: "max-h-[16cqw]", side: 2 },
} as const;

function Band({ band, size }: { band: PosterBand; size: keyof typeof SIZES }) {
  const { era } = band;
  const s = SIZES[size];
  const side = era.covers.length >= s.side * s.side ? s.side : era.covers.length >= 4 ? 2 : 1;
  const covers = era.covers.slice(0, side * side);
  return (
    <div
      className="flex min-h-[9cqw] items-stretch justify-between gap-[3cqw] p-[2.4cqw]"
      style={{ flexGrow: band.weeks, flexBasis: 0, background: era.theme.bg, color: era.theme.ink } as CSSProperties}
    >
      <div className="flex min-w-0 flex-col justify-between">
        <div>
          <p className={s.meta} style={{ color: era.theme.soft }}>
            {era.dateLabel}
          </p>
          <p className={`era-title mt-[0.6cqw] ${s.phrase}`}>{era.phrase}</p>
        </div>
        <p className={`mt-[1.2cqw] ${s.meta}`} style={{ color: era.theme.soft }}>
          {era.artists
            .slice(0, 3)
            .map((a) => a.name)
            .join(", ")}
        </p>
      </div>
      {covers.length ? (
        <div
          className={`grid aspect-square h-full shrink-0 gap-[0.3cqw] self-end ${s.mosaic}`}
          style={{ gridTemplateColumns: `repeat(${side}, minmax(0, 1fr))` }}
        >
          {covers.map((c) => (
            <div key={c.id} className="relative">
              <Image src={c.imageUrl} alt="" fill unoptimized loading="eager" className="object-cover" />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

async function Poster({ year }: { year: number }) {
  const { eras } = await loadStory();
  const p = posterYear(eras, year);
  if (p.bands.length === 0 && !p.years.length) notFound();

  return (
    <div className="poster-page min-h-dvh">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-6 py-10 sm:px-10 print:hidden">
        <SiteHeader current="/poster" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <nav aria-label="Years" className="flex gap-4">
            {p.years.map((y) => (
              <Link
                key={y}
                href={`/poster/${y}`}
                aria-current={y === year ? "page" : undefined}
                className="text-soft hover:text-ink aria-[current=page]:text-ink tabular aria-[current=page]:underline aria-[current=page]:underline-offset-4"
              >
                {y}
              </Link>
            ))}
          </nav>
          <PrintButton />
        </div>
        <p className="text-soft text-sm">Prints at 18 × 24 in. In the print dialog, choose that paper size (or save as PDF) and turn on background graphics.</p>
      </div>

      <div className="px-6 pb-16 sm:px-10 print:p-0">
        <article className="poster mx-auto" aria-label={`${year} poster`}>
          <header className="flex items-end justify-between gap-[4cqw]">
            <h1 className="era-title text-[22cqw] leading-[0.8]">{year}</h1>
            <p className="pb-[1.5cqw] text-right text-[1.7cqw] leading-snug">
              <span className="tabular">{p.plays.toLocaleString("en-US")}</span> plays
              <br />
              {p.bands.length} {p.bands.length === 1 ? "era" : "eras"}
            </p>
          </header>

          {p.bands.length ? (
            <div className="mt-[4cqw] flex min-h-0 flex-1 flex-col gap-[0.5cqw]">
              {p.bands.map((b) => (
                <Band key={b.era.id} band={b} size={p.bands.length <= 2 ? "lg" : p.bands.length <= 5 ? "md" : "sm"} />
              ))}
            </div>
          ) : (
            <p className="mt-[4cqw] flex-1 text-[2.5cqw]">No eras in {year}.</p>
          )}

          <footer className="mt-[3cqw] flex justify-between text-[1.5cqw]">
            <span>{p.topArtist ? `Most played: ${p.topArtist.name}` : ""}</span>
            <span>Eras</span>
          </footer>
        </article>
      </div>
    </div>
  );
}
