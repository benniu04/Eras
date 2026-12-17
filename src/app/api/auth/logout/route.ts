import { endSession } from "@/lib/auth";
import { isSameOrigin } from "@/lib/same-origin";

export async function POST(request: Request) {
  // Only accept sign-outs started from this site, so a form elsewhere can't sign you out.
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });

  await endSession();
  // Relative, so it stays on the host you're on (request.url says localhost in dev).
  return new Response(null, { status: 303, headers: { Location: "/" } });
}
