import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

export function Shell({ children }: { children?: ReactNode }) {
  return <main className="mx-auto flex min-h-dvh max-w-7xl flex-col justify-center px-6 py-24 sm:px-10">{children}</main>;
}

export function SignIn() {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      {/* A record sliding in from the right edge: the one picture of what this site is. */}
      <div
        className="pointer-events-none absolute right-[-40vw] bottom-[-34vw] w-[130vw] sm:top-1/2 sm:right-[-34vw] sm:bottom-auto sm:w-[90vw] sm:-translate-y-1/2 lg:right-[-20vw] lg:w-[64vw]"
        aria-hidden="true"
      >
        <div className="record" style={{ "--vinyl": "#12082a" } as CSSProperties}>
          <div className="record-disc" style={{ left: 0, top: 0, width: "62.5cqw" }}>
            <div className="record-label" />
          </div>
        </div>
      </div>

      <Shell>
        <div className="relative">
          <h1 className="display text-accent text-[clamp(5rem,17vw,11.5rem)]" style={{ "--w": 150 } as CSSProperties}>
            Eras
          </h1>
          <p className="mt-8 max-w-[22ch] text-[clamp(1.375rem,2.6vw,2rem)] leading-snug">
            Your Spotify listening, told in chapters.
          </p>
          <a
            href="/api/auth/login"
            className="bg-accent text-bg wide mt-10 inline-block rounded-full px-7 py-3.5 text-lg font-bold transition-transform hover:scale-[1.03] active:scale-[0.98]"
          >
            Sign in with Spotify
          </a>
        </div>
      </Shell>
    </div>
  );
}

const LINKS = [
  { href: "/", label: "Timeline" },
  { href: "/compare", label: "Now vs. a year ago" },
  { href: "/poster", label: "Year poster" },
] as const;

export function SiteHeader({ current }: { current: (typeof LINKS)[number]["href"] }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 print:hidden">
      <Link href="/" className="display text-accent text-[1.75rem]" style={{ "--w": 150 } as CSSProperties}>
        Eras
      </Link>
      <nav aria-label="Pages" className="flex flex-wrap items-center gap-x-1 gap-y-2 text-[0.9375rem]">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={l.href === current ? "page" : undefined}
            className="text-soft hover:text-ink aria-[current=page]:bg-ink aria-[current=page]:text-bg rounded-full px-3.5 py-1.5 font-medium transition-colors"
          >
            {l.label}
          </Link>
        ))}
        <form action="/api/auth/logout" method="post">
          <button type="submit" className="text-soft hover:text-ink rounded-full px-3.5 py-1.5 font-medium transition-colors">
            Sign out
          </button>
        </form>
      </nav>
    </div>
  );
}
