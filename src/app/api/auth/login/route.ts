import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { authorizeUrl } from "@/lib/spotify";

export async function GET() {
  const state = randomBytes(16).toString("hex");
  (await cookies()).set("spotify_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 600,
    path: "/",
  });
  return Response.redirect(authorizeUrl(state));
}
