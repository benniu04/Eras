"use client";

import { useLinkStatus } from "next/link";
import type { ReactNode } from "react";

/** A link's text, lit as soon as it's clicked: the page stays put until the next one is ready. */
export function LinkLabel({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return <span className={pending ? "text-ink" : undefined}>{children}</span>;
}
