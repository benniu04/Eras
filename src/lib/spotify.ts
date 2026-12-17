import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

const ACCOUNTS = "https://accounts.spotify.com";
const API = "https://api.spotify.com/v1";

export const SCOPES = [
  "user-read-recently-played",
  "user-top-read",
  "streaming",
  "user-read-email",
  "user-read-private",
  "user-modify-playback-state",
  "playlist-modify-private",
].join(" ");

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var ${name}`);
  return v;
}

function basicAuth(): string {
  return "Basic " + Buffer.from(`${env("SPOTIFY_CLIENT_ID")}:${env("SPOTIFY_CLIENT_SECRET")}`).toString("base64");
}

export function authorizeUrl(state: string): string {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: env("SPOTIFY_CLIENT_ID"),
    scope: SCOPES,
    redirect_uri: env("SPOTIFY_REDIRECT_URI"),
    state,
  });
  return `${ACCOUNTS}/authorize?${params}`;
}

type TokenResponse = { access_token: string; refresh_token?: string; expires_in: number };

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(`${ACCOUNTS}/api/token`, {
    method: "POST",
    headers: { Authorization: basicAuth(), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
  });
  if (!res.ok) throw new Error(`Spotify token error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function exchangeCode(code: string): Promise<TokenResponse> {
  return tokenRequest({ grant_type: "authorization_code", code, redirect_uri: env("SPOTIFY_REDIRECT_URI") });
}

/** Returns a valid access token for the single stored user, refreshing if needed. */
export async function getAccessToken(): Promise<string> {
  const [row] = await db.select().from(schema.spotifyAuth).limit(1);
  if (!row) throw new Error("No Spotify account connected. Visit /api/auth/login first.");
  if (row.accessToken && row.expiresAt && row.expiresAt.getTime() > Date.now() + 60_000) {
    return row.accessToken;
  }
  const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: row.refreshToken });
  await db
    .update(schema.spotifyAuth)
    .set({
      accessToken: t.access_token,
      expiresAt: new Date(Date.now() + t.expires_in * 1000),
      ...(t.refresh_token ? { refreshToken: t.refresh_token } : {}),
    })
    .where(eq(schema.spotifyAuth.userId, row.userId));
  return t.access_token;
}

/** GET against the Spotify Web API with retry on 429. */
export async function spotifyGet<T>(path: string, token?: string): Promise<T> {
  const accessToken = token ?? (await getAccessToken());
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(path.startsWith("http") ? path : `${API}${path}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.status === 429) {
      const wait = Number(res.headers.get("Retry-After") ?? "2");
      await new Promise((r) => setTimeout(r, (wait + 1) * 1000));
      continue;
    }
    if (!res.ok) throw new Error(`Spotify GET ${path} failed ${res.status}: ${await res.text()}`);
    return res.json() as Promise<T>;
  }
  throw new Error(`Spotify GET ${path}: too many retries`);
}

/** Thrown for a failed Spotify request, so callers can react to the status (e.g. 403). */
export class SpotifyError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Sends a JSON body to the Spotify Web API with retry on 429. Some endpoints reply with no body. */
async function spotifySend<T>(method: "POST" | "PUT", path: string, body: unknown, token?: string): Promise<T> {
  const accessToken = token ?? (await getAccessToken());
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.status === 429) {
      const wait = Number(res.headers.get("Retry-After") ?? "2");
      await new Promise((r) => setTimeout(r, (wait + 1) * 1000));
      continue;
    }
    if (!res.ok) throw new SpotifyError(`Spotify ${method} ${path} failed ${res.status}: ${await res.text()}`, res.status);
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }
  throw new Error(`Spotify ${method} ${path}: too many retries`);
}

export const spotifyPost = <T>(path: string, body: unknown, token?: string) => spotifySend<T>("POST", path, body, token);
export const spotifyPut = <T>(path: string, body: unknown, token?: string) => spotifySend<T>("PUT", path, body, token);

// --- Minimal Spotify object types ---
export type SpotifyImage = { url: string; width: number | null; height: number | null };
export type SpotifyArtistRef = { id: string; name: string };
export type SpotifyTrack = {
  id: string;
  name: string;
  duration_ms: number;
  preview_url: string | null;
  album: { id: string; name: string; images: SpotifyImage[] };
  artists: SpotifyArtistRef[];
};
export type RecentlyPlayed = {
  items: { played_at: string; track: SpotifyTrack }[];
  cursors: { after: string; before: string } | null;
};
