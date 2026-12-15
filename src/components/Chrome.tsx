import Link from "next/link";
import type { ReactNode } from "react";

export function Shell({ children }: { children?: ReactNode }) {
  return <main className="mx-auto flex min-h-dvh max-w-6xl flex-col justify-center px-6 py-24 sm:px-10">{children}</main>;
}

export function SignIn() {
  return (
    <Shell>
      <h1 className="era-title text-[clamp(4rem,14vw,11rem)]">Eras</h1>
      <p className="text-soft mt-6 max-w-[40ch] text-xl">Your Spotify listening, told in chapters.</p>
      <a
        href="/api/auth/login"
        className="bg-ink text-bg mt-10 self-start rounded-full px-6 py-3 font-medium transition-opacity hover:opacity-85"
      >
        Sign in with Spotify
      </a>
    </Shell>
  );
}

const LINKS = [
  { href: "/", label: "Timeline" },
  { href: "/compare", label: "Now vs. a year ago" },
  { href: "/poster", label: "Year poster" },
] as const;

export function SiteHeader({ current }: { current: (typeof LINKS)[number]["href"] }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3 print:hidden">
      <Link href="/" className="text-lg font-semibold">
        Eras
      </Link>
      <nav aria-label="Pages" className="flex flex-wrap items-baseline gap-x-6 gap-y-2 text-sm">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={l.href === current ? "page" : undefined}
            className="text-soft hover:text-ink aria-[current=page]:text-ink transition-colors aria-[current=page]:underline aria-[current=page]:underline-offset-4"
          >
            {l.label}
          </Link>
        ))}
        <form action="/api/auth/logout" method="post">
          <button type="submit" className="text-soft hover:text-ink transition-colors">
            Sign out
          </button>
        </form>
      </nav>
    </div>
  );
}
