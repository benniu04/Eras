import { endSession } from "@/lib/auth";

export async function POST(request: Request) {
  // Only accept sign-outs started from this site. Browsers set Origin themselves and pages
  // can't change it, so a form on another site can't sign you out (CSRF).
  const origin = request.headers.get("origin");
  if (origin !== new URL(request.url).origin) return new Response("Forbidden", { status: 403 });

  await endSession();
  return Response.redirect(new URL("/", request.url), 303);
}
