import type { StoryEra } from "@/lib/story";

/**
 * Every era as one thin band, its width set by how many weeks it lasted and its color the
 * era's accent: the only place every era's color shows at once. Each band jumps to its chapter.
 */
export function EraStrip({ eras }: { eras: StoryEra[] }) {
  return (
    <nav aria-label="Eras">
      <ol className="flex h-4 items-center gap-1">
        {eras.map((e) => (
          <li key={e.id} style={{ flexGrow: Math.max(1, e.weeks.length) }} className="h-full min-w-2 basis-0">
            <a
              href={`#era-${e.id}`}
              className="group flex h-full items-center"
              title={`${e.dateLabel}: ${e.phrase}`}
              aria-label={`${e.dateLabel}: ${e.phrase}`}
            >
              <span
                className="block h-1 w-full rounded-full transition-[height] duration-200 group-hover:h-full group-focus-visible:h-full"
                style={{ background: e.theme.accent }}
              />
            </a>
          </li>
        ))}
      </ol>
      <div className="text-soft mt-3 flex justify-between text-[0.9375rem]">
        <span>{eras[0].dateLabel}</span>
        {eras.length > 1 ? <span>{eras.at(-1)!.ongoing ? "Now" : eras.at(-1)!.dateLabel}</span> : null}
      </div>
    </nav>
  );
}
