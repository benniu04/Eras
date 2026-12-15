"use client";

import Image from "next/image";
import { usePlayer } from "./Player";

type Props = {
  trackId: string;
  name: string;
  artist: string | null;
  when: string; // preformatted on the server, in your timezone
  imageUrl: string | null;
  previewUrl: string | null;
};

/** "The first song of this era", with a play button. */
export function FirstSong({ trackId, name, artist, when, imageUrl, previewUrl }: Props) {
  const player = usePlayer();
  const isThis = player.trackId === trackId;
  const status = isThis ? player.status : "idle";
  const label =
    status === "connecting" ? "Starting…" : status === "playing" ? "Pause" : status === "paused" ? "Resume" : "Play";

  return (
    <div className="flex items-center gap-4">
      {imageUrl ? (
        <Image src={imageUrl} alt="" width={64} height={64} className="size-16 shrink-0 rounded-[2px]" />
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="text-soft text-sm">First song of this era, {when}</p>
        <p className="truncate text-lg font-medium">
          {name}
          {artist ? <span className="text-soft font-normal"> by {artist}</span> : null}
        </p>
        {isThis && player.message ? (
          <p className="text-soft mt-1 text-sm" role="status">
            {player.message}{" "}
            <a className="underline underline-offset-2" href={`https://open.spotify.com/track/${trackId}`} target="_blank" rel="noreferrer">
              Open in Spotify
            </a>
          </p>
        ) : null}
      </div>
      <button
        type="button"
        disabled={status === "connecting"}
        onClick={() => (status === "playing" || status === "paused" ? player.toggle() : player.play(trackId, previewUrl))}
        className="border-soft/40 hover:border-ink shrink-0 rounded-full border px-5 py-2 text-sm font-medium transition-colors disabled:opacity-60"
        aria-label={`${label} ${name}`}
      >
        {label}
      </button>
    </div>
  );
}
