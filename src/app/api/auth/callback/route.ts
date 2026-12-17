import { cookies } from "next/headers";
import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { startSession } from "@/lib/auth";
import { exchangeCode, spotifyGet } from "@/lib/spotify";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const expected = jar.get("spotify_oauth_state")?.value;
  jar.delete("spotify_oauth_state");

  if (url.searchParams.get("error")) {
    return new Response(`Spotify login failed: ${url.searchParams.get("error")}`, { status: 400 });
  }
  if (!code || !state || state !== expected) {
    return new Response("Invalid OAuth state", { status: 400 });
  }

  const tokens = await exchangeCode(code);
  const me = await spotifyGet<{ id: string }>("/me", tokens.access_token);
  if (me.id !== process.env.ALLOWED_SPOTIFY_ID) {
    return new Response("This Spotify account is not allowed.", { status: 403 });
  }
  if (!tokens.refresh_token) {
    return new Response("Spotify did not return a refresh token.", { status: 500 });
  }

  await db
    .insert(schema.spotifyAuth)
    .values({
      userId: me.id,
      refreshToken: tokens.refresh_token,
      accessToken: tokens.access_token,
      expiresAt: new Date(Date.now() + tokens.expires_in * 1000),
    })
    .onConflictDoUpdate({
      target: schema.spotifyAuth.userId,
      set: {
        refreshToken: sql`excluded.refresh_token`,
        accessToken: sql`excluded.access_token`,
        expiresAt: sql`excluded.expires_at`,
      },
    });

  await startSession(me.id);
  // Relative, so it stays on the host you're on (request.url says localhost in dev).
  return new Response(null, { status: 303, headers: { Location: "/" } });
}
