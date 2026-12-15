import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type CSSProperties } from "react";
import { Shell, SignIn, SiteHeader } from "@/components/Chrome";
import { titleWidth } from "@/components/EraChapter";
import { PrintButton } from "@/components/PrintButton";
import { isSignedIn } from "@/lib/auth";
import { DEFAULT_THEME, type Theme, vinyl } from "@/lib/color";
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
const themeVars = (t: Theme, bg: string) => ({ "--bg": bg, "--ink": t.ink, "--soft": t.soft, "--accent": t.accent });

const SIZES = {
  lg: { phrase: 11, meta: "text-[2.1cqw]", mosaic: "max-h-[46cqw]", side: 3 },
  md: { phrase: 6, meta: "text-[1.8cqw]", mosaic: "max-h-[26cqw]", side: 2 },
  sm: { phrase: 4, meta: "text-[1.5cqw]", mosaic: "max-h-[16cqw]", side: 2 },
} as const;

function Band({ band, size }: { band: PosterBand; size: keyof typeof SIZES }) {
  const { era } = band;
  const s = SIZES[size];
  const side = era.covers.length >= s.side * s.side ? s.side : era.covers.length >= 4 ? 2 : 1;
  const covers = era.covers.slice(0, side * side);
  const w = titleWidth(era.weeks.length);
  const date = (
    <p className={`${s.meta} font-semibold`} style={{ color: era.theme.soft }}>
      {era.dateLabel}
    </p>
  );
  const title = (
    <p
      className="display mt-[0.8cqw]"
      style={{ "--w": w, color: era.theme.accent, fontSize: `${(s.phrase * 1.6) / (0.6 + w / 100)}cqw` } as CSSProperties}
    >
      {era.phrase}
    </p>
  );
  const artists = (
    <p className={`${s.meta} min-w-0`} style={{ color: era.theme.soft }}>
      {era.artists
        .slice(0, 3)
        .map((a) => a.name)
        .join(", ")}
    </p>
  );
  const mosaic = covers.length ? (
    <div
      className={`grid aspect-square shrink-0 gap-[0.25cqw] overflow-hidden rounded-[0.6cqw] ${s.mosaic} ${size === "lg" ? "h-[46cqw] min-h-0" : "h-full self-end"}`}
      style={{ gridTemplateColumns: `repeat(${side}, minmax(0, 1fr))` }}
    >
      {covers.map((c) => (
        <div key={c.id} className="relative">
          <Image src={c.imageUrl} alt="" fill unoptimized loading="eager" className="object-cover" />
        </div>
      ))}
    </div>
  ) : null;
  const style = {
    flexGrow: band.weeks,
    flexBasis: 0,
    background: era.theme.bg,
    color: era.theme.ink,
    boxShadow: `inset 0 0.8cqw 0 ${era.theme.accent}`,
  } as CSSProperties;

  // A year with one or two eras gives each title the full width, with the covers below it.
  if (size === "lg") {
    return (
      <div className="flex min-h-0 flex-col justify-between gap-[3cqw] rounded-[1.2cqw] p-[2.6cqw] pt-[3.4cqw]" style={style}>
        <div>
          {date}
          {title}
        </div>
        <div className="flex min-h-0 items-end justify-between gap-[3cqw]">
          {artists}
          {mosaic}
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-stretch justify-between gap-[3cqw] rounded-[1.2cqw] p-[2.6cqw] pt-[3.4cqw]" style={style}>
      <div className="flex min-w-0 flex-col justify-between">
        <div>
          {date}
          {title}
        </div>
        <div className="mt-[1.2cqw]">{artists}</div>
      </div>
      {mosaic}
    </div>
  );
}

async function Poster({ year }: { year: number }) {
  const { eras } = await loadStory();
  const p = posterYear(eras, year);
  if (p.bands.length === 0 && !p.years.length) notFound();

  // The sheet takes the colors of the era that filled most of the year.
  const lead = p.bands.reduce<PosterBand | null>((a, b) => (!a || b.weeks > a.weeks ? b : a), null);
  const sheet = lead?.era.theme ?? DEFAULT_THEME;

  return (
    // The page around the sheet is the same color, darkened: the table the poster lies on.
    <div className="poster-page bg-bg text-ink min-h-dvh" style={{ ...themeVars(sheet, vinyl(sheet)), "--poster-bg": sheet.bg } as CSSProperties}>
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-6 pt-8 pb-10 sm:px-10 print:hidden">
        <SiteHeader current="/poster" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <nav aria-label="Years" className="-ml-3.5 flex flex-wrap gap-1">
            {p.years.map((y) => (
              <Link
                key={y}
                href={`/poster/${y}`}
                aria-current={y === year ? "page" : undefined}
                className="text-soft hover:text-ink aria-[current=page]:bg-ink aria-[current=page]:text-bg tabular rounded-full px-3.5 py-1.5 font-semibold transition-colors"
              >
                {y}
              </Link>
            ))}
          </nav>
          <PrintButton />
        </div>
        <p className="text-soft text-[0.9375rem]">Prints at 18 × 24 in. In the print dialog, choose that paper size (or save as PDF) and turn on background graphics.</p>
      </div>

      <div className="px-6 pb-16 sm:px-10 print:p-0">
        <article
          className="poster mx-auto rounded-[1.5cqw] print:rounded-none"
          style={{ background: sheet.bg, color: sheet.ink }}
          aria-label={`${year} poster`}
        >
          <header className="flex items-end justify-between gap-[4cqw]">
            <h1 className="display text-[21cqw] leading-[0.78]" style={{ "--w": 150, color: sheet.accent } as CSSProperties}>
              {year}
            </h1>
            <p className="wide pb-[1.5cqw] text-right text-[2cqw] leading-snug font-semibold whitespace-nowrap">
              <span className="tabular">{p.plays.toLocaleString("en-US")}</span> plays
              <br />
              {p.bands.length} {p.bands.length === 1 ? "era" : "eras"}
            </p>
          </header>

          {p.bands.length ? (
            <div className="mt-[4cqw] flex min-h-0 flex-1 flex-col gap-[1cqw]">
              {p.bands.map((b) => (
                <Band key={b.era.id} band={b} size={p.bands.length <= 2 ? "lg" : p.bands.length <= 5 ? "md" : "sm"} />
              ))}
            </div>
          ) : (
            <p className="mt-[4cqw] flex-1 text-[2.5cqw]">No eras in {year}.</p>
          )}

          <footer className="mt-[3cqw] flex justify-between text-[1.7cqw] font-semibold" style={{ color: sheet.soft }}>
            <span>{p.topArtist ? `Most played: ${p.topArtist.name}` : ""}</span>
            <span className="display" style={{ "--w": 150, color: sheet.accent } as CSSProperties}>
              Eras
            </span>
          </footer>
        </article>
      </div>
    </div>
  );
}
