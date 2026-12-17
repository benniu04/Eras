import { ViewTransition, type ReactNode } from "react";

/**
 * Crossfades one page into the next (styles in globals.css). Each page renders its own: in the
 * layout it would never enter or exit. Pages using it have no Suspense fallback, so the page
 * you're on stays until the next one is ready instead of blanking.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page" exit="page" default="none">
      {children}
    </ViewTransition>
  );
}
