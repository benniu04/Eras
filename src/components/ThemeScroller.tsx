"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { Theme } from "@/lib/color";

const KEYS = ["bg", "ink", "soft", "accent"] as const;

function apply(el: HTMLElement, theme: Theme) {
  for (const k of KEYS) el.style.setProperty(`--${k}`, theme[k]);
  // Keep the browser chrome and overscroll area in step with the chapter.
  document.documentElement.style.setProperty("--bg", theme.bg);
}

/**
 * Wraps the story and repaints it with the colors of whichever chapter crosses the
 * middle of the screen. Chapters mark themselves with data-theme (JSON).
 */
export function ThemeScroller({ initial, children }: { initial: Theme; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    apply(root, initial);
    const sections = root.querySelectorAll<HTMLElement>("[data-theme]");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) apply(root, JSON.parse(e.target.getAttribute("data-theme")!) as Theme);
        }
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [initial]);

  const style = Object.fromEntries(KEYS.map((k) => [`--${k}`, initial[k]]));
  return (
    <div ref={ref} className="story min-h-dvh" style={style}>
      {children}
    </div>
  );
}
