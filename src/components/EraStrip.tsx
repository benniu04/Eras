import type { StoryEra } from "@/lib/story";

/**
 * Every era as one band, its width set by how many weeks it lasted and its color taken
 * from its cover art. Each band jumps to its chapter.
 */
export function EraStrip({ eras }: { eras: StoryEra[] }) {
  return (
    <nav aria-label="Eras">
      <ol className="flex h-3 gap-[2px]">
        {eras.map((e) => (
          <li key={e.id} style={{ flexGrow: Math.max(1, e.weeks.length) }} className="min-w-2 basis-0">
            <a
              href={`#era-${e.id}`}
              className="block h-full rounded-[2px] transition-[height] hover:h-[150%]"
              style={{ background: e.theme.accent }}
              aria-label={`${e.dateLabel}: ${e.phrase}`}
              title={`${e.dateLabel}: ${e.phrase}`}
            />
          </li>
        ))}
      </ol>
      <div className="text-soft mt-2 flex justify-between text-sm">
        <span>{eras[0].dateLabel}</span>
        {eras.length > 1 ? <span>{eras.at(-1)!.ongoing ? "Now" : eras.at(-1)!.dateLabel}</span> : null}
      </div>
    </nav>
  );
}
