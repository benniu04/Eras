import { isSignedIn } from "@/lib/auth";
import { getAccessToken } from "@/lib/spotify";

/** Hands the browser a short-lived Spotify token for the Web Playback SDK. */
export async function GET() {
  if (!(await isSignedIn())) return new Response("Unauthorized", { status: 401 });
  try {
    return Response.json({ token: await getAccessToken() }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
