import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * A tiny signed cookie: "<userId base64url>.<expiry seconds>.<hmac>". The site has one
 * user, so the cookie only needs to prove "this browser signed in as that Spotify id".
 */
export const SESSION_COOKIE = "eras_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function key(): string {
  // SESSION_SECRET if set; otherwise derived from the Spotify client secret, which the
  // server already keeps private. Changing either one signs you out.
  const secret = process.env.SESSION_SECRET || process.env.SPOTIFY_CLIENT_SECRET;
  if (!secret) throw new Error("Missing SESSION_SECRET (or SPOTIFY_CLIENT_SECRET)");
  return createHmac("sha256", secret).update("eras-session-v1").digest("hex");
}

function sign(payload: string): string {
  return createHmac("sha256", key()).update(payload).digest("base64url");
}

export function signSession(userId: string, now: number = Date.now()): string {
  const exp = Math.floor(now / 1000) + SESSION_MAX_AGE;
  const payload = `${Buffer.from(userId).toString("base64url")}.${exp}`;
  return `${payload}.${sign(payload)}`;
}

/** Returns the signed-in user id, or null if the cookie is missing, forged, or expired. */
export function verifySession(value: string | undefined, now: number = Date.now()): string | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [id, exp, mac] = parts;
  const expected = Buffer.from(sign(`${id}.${exp}`));
  const given = Buffer.from(mac);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  if (!/^\d+$/.test(exp) || Number(exp) * 1000 < now) return null;
  return Buffer.from(id, "base64url").toString();
}
