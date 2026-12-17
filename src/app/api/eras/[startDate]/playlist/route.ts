import { isSignedIn } from "@/lib/auth";
import { saveEraPlaylist } from "@/lib/playlist-data";
import { isSameOrigin } from "@/lib/same-origin";
import { SpotifyError } from "@/lib/spotify";

// An era can still go away under an open page, when a rebuild moves its start date.
const ERA_GONE = "Your eras changed since this page loaded. Refresh and try again.";

/**
 * Saves an era as a private Spotify playlist, or updates the one already saved. Eras are named
 * by start date: their ids are replaced on every rebuild, which breaks pages already open.
 */
export async function POST(request: Request, { params }: { params: Promise<{ startDate: string }> }) {
  // Same-origin only, like sign-out: another site can't make playlists in your account.
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  if (!(await isSignedIn())) return Response.json({ error: "Sign in first." }, { status: 401 });

  const { startDate } = await params;
  try {
    const playlist = await saveEraPlaylist(startDate);
    if (!playlist) return Response.json({ error: ERA_GONE }, { status: 404 });
    return Response.json(playlist);
  } catch (err) {
    if (err instanceof SpotifyError && (err.status === 401 || err.status === 403)) {
      return Response.json({ error: "Spotify needs permission to make playlists. Sign out and sign in again." }, { status: 403 });
    }
    console.error(err);
    // In development, show the real reason; in production, keep Spotify's response private.
    const detail = process.env.NODE_ENV === "production" ? "" : ` (${err instanceof Error ? err.message : String(err)})`;
    return Response.json({ error: `Couldn't make the playlist. Try again.${detail}` }, { status: 500 });
  }
}
