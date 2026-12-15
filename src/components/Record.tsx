"use client";

import Image from "next/image";
import type { StoryEra } from "@/lib/story";
import { usePlayer } from "./Player";

type Props = {
  covers: StoryEra["covers"];
  firstSong: StoryEra["firstSong"];
  when: string | null; // when the first song played, preformatted on the server in your timezone
  vinyl: string;
};

function Sleeve({ covers }: { covers: StoryEra["covers"] }) {
  // A full 3×3 when there are nine covers; otherwise the largest square that fits.
  const side = covers.length >= 9 ? 3 : covers.length >= 4 ? 2 : 1;
  const shown = covers.slice(0, side * side);
  return (
    <div className="record-sleeve grid gap-px" style={{ gridTemplateColumns: `repeat(${side}, minmax(0, 1fr))` }}>
      {shown.map((c, i) => (
        <div key={c.id} className="relative aspect-square">
          <Image
            src={c.imageUrl}
            alt={c.name}
            fill
            sizes={`(min-width: 1024px) ${Math.round(380 / side)}px, ${Math.round(70 / side)}vw`}
            className="object-cover"
            priority={i < side}
          />
        </div>
      ))}
    </div>
  );
}

/**
 * The era as a record: its most-played covers make the sleeve, and the first song you
 * played in it is on the vinyl. Playing slides the disc out and spins it.
 */
export function Record({ covers, firstSong, when, vinyl }: Props) {
  const player = usePlayer();
  const isThis = !!firstSong && player.trackId === firstSong.trackId;
  const status = isThis ? player.status : "idle";
  const label =
    status === "connecting" ? "Starting" : status === "playing" ? "Pause" : status === "paused" ? "Resume" : "Play";

  return (
    <figure className="flex flex-col gap-6">
      <div className="record" data-state={status} style={{ ["--vinyl" as string]: vinyl }} aria-hidden="true">
        {firstSong ? (
          <div className="record-disc">
            <div className="record-spin">
              <div className="record-label">
                {firstSong.imageUrl ? (
                  <Image src={firstSong.imageUrl} alt="" fill sizes="120px" className="object-cover" />
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
        <Sleeve covers={covers} />
      </div>

      {firstSong ? (
        <figcaption className="flex items-center gap-5">
          <button
            type="button"
            disabled={status === "connecting"}
            onClick={() =>
              status === "playing" || status === "paused" ? player.toggle() : player.play(firstSong.trackId, firstSong.previewUrl)
            }
            className="bg-accent text-bg grid size-14 shrink-0 place-items-center rounded-full transition-transform hover:scale-105 active:scale-95 disabled:opacity-60"
            aria-label={`${label} ${firstSong.name}`}
          >
            {status === "playing" ? (
              <svg viewBox="0 0 20 20" className="size-5" aria-hidden="true">
                <rect x="4" y="3" width="4" height="14" rx="1" fill="currentColor" />
                <rect x="12" y="3" width="4" height="14" rx="1" fill="currentColor" />
              </svg>
            ) : (
              <svg viewBox="0 0 20 20" className="ml-0.5 size-5" aria-hidden="true">
                <path d="M5 3.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 5 3.2Z" fill="currentColor" />
              </svg>
            )}
          </button>
          <div className="min-w-0">
            <p className="text-soft text-[0.9375rem]">First song of this era{when ? `, ${when}` : ""}</p>
            <p className="wide truncate text-xl font-semibold">
              {firstSong.name}
              {firstSong.artist ? <span className="text-soft font-normal"> by {firstSong.artist}</span> : null}
            </p>
            {isThis && player.message ? (
              <p className="text-soft mt-1 text-[0.9375rem]" role="status">
                {player.message}{" "}
                <a
                  className="text-ink underline underline-offset-2"
                  href={`https://open.spotify.com/track/${firstSong.trackId}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in Spotify
                </a>
              </p>
            ) : null}
          </div>
        </figcaption>
      ) : null}
    </figure>
  );
}
