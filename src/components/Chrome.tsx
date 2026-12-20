import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { DEFAULT_THEME } from "@/lib/color";
import { Grooves } from "./Grooves";
import { LinkLabel } from "./LinkLabel";

export function Shell({ children }: { children?: ReactNode }) {
  return <main className="mx-auto flex min-h-dvh max-w-7xl flex-col justify-center px-6 py-24 sm:px-10">{children}</main>;
}

export function SignIn() {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <Grooves accent={DEFAULT_THEME.accent} className="absolute inset-0 size-full" />
      <main className="relative mx-auto flex min-h-dvh max-w-7xl flex-col justify-end px-6 pt-24 pb-16 sm:px-10 sm:pb-24">
        <h1 className="display text-[clamp(4.5rem,15vw,12rem)]" style={{ "--w": 125 } as CSSProperties}>
          Eras
        </h1>
        <p className="text-soft mt-6 max-w-[26ch] text-xl">Your Spotify listening, told in chapters.</p>
        <a
          href="/api/auth/login"
          className="bg-ink mt-10 self-start rounded-full px-6 py-3 font-medium text-black transition-colors hover:bg-white"
        >
          Sign in with Spotify
        </a>
      </main>
    </div>
  );
}

const LINKS = [
  { href: "/", label: "Timeline" },
  { href: "/week", label: "This week" },
  { href: "/compare", label: "Now vs. a year ago" },
  { href: "/poster", label: "Year poster" },
] as const;

export function SiteHeader({ current }: { current: (typeof LINKS)[number]["href"] }) {
  return (
    <div className="site-header flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3 print:hidden">
      <Link href="/" className="font-semibold tracking-tight">
        Eras
      </Link>
      <nav aria-label="Pages" className="flex flex-wrap items-baseline gap-x-6 gap-y-2 text-[0.9375rem]">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={l.href === current ? "page" : undefined}
            className="text-soft hover:text-ink aria-[current=page]:text-ink transition-colors"
          >
            <LinkLabel>{l.label}</LinkLabel>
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
