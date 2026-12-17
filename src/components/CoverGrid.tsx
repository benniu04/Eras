import Image from "next/image";
import type { AlbumTotal } from "@/lib/compare";

/**
 * The most played album covers, each linking to the album on Spotify. `wide` is one row of six
 * on large screens; otherwise it's three across.
 */
export function CoverGrid({ albums, wide = false }: { albums: AlbumTotal[]; wide?: boolean }) {
  const covers = albums.filter((a) => a.imageUrl).slice(0, 6);
  if (!covers.length) return <div />;
  return (
    <ul className={`grid grid-cols-3 gap-1 self-start ${wide ? "md:grid-cols-6" : ""}`}>
      {covers.map((a) => {
        const plays = `${a.plays} ${a.plays === 1 ? "play" : "plays"}`;
        return (
          <li key={a.id}>
            <a
              href={`https://open.spotify.com/album/${a.id}`}
              target="_blank"
              rel="noreferrer"
              title={`${a.name}: ${plays}`}
              aria-label={`${a.name}, ${plays}. Opens in Spotify`}
              className="block"
            >
              <Image
                src={a.imageUrl!}
                alt=""
                width={300}
                height={300}
                sizes="(min-width: 768px) 200px, 33vw"
                className="aspect-square w-full rounded-[4px] object-cover"
              />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
