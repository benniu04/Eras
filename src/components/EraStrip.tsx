import type { StoryEra } from "@/lib/story";

/**
 * Every era as one band, its width set by how many weeks it lasted and its colors taken
 * from its cover art. Each band jumps to its chapter.
 */
export function EraStrip({ eras }: { eras: StoryEra[] }) {
  return (
    <nav aria-label="Eras">
      <ol className="flex h-16 items-end gap-1">
        {eras.map((e) => (
          <li key={e.id} style={{ flexGrow: Math.max(1, e.weeks.length) }} className="h-full min-w-3 basis-0">
            <a
              href={`#era-${e.id}`}
              className="flex h-full items-end overflow-hidden rounded-md p-2.5 transition-[height] duration-300 hover:h-[calc(100%+0.5rem)] focus-visible:h-[calc(100%+0.5rem)]"
              style={{ background: e.theme.accent, color: e.theme.bg }}
              title={`${e.dateLabel}: ${e.phrase}`}
            >
              <span className="sr-only">
                {e.dateLabel}: {e.phrase}
              </span>
              {/* Room permitting, the band names its era. */}
              <span aria-hidden="true" className="truncate text-[0.9375rem] font-bold">
                {e.phrase}
              </span>
            </a>
          </li>
        ))}
      </ol>
      <div className="text-soft mt-2.5 flex justify-between text-[0.9375rem]">
        <span>{eras[0].dateLabel}</span>
        {eras.length > 1 ? <span>{eras.at(-1)!.ongoing ? "Now" : eras.at(-1)!.dateLabel}</span> : null}
      </div>
    </nav>
  );
}
