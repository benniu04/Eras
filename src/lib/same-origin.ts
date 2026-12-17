/**
 * True when the request was sent by a page on this site. Browsers set Origin themselves and
 * pages can't change it, so this blocks forms and scripts on other sites (CSRF).
 *
 * Compared with the Host header rather than request.url: the dev server rewrites
 * request.url to localhost even when the page is open at 127.0.0.1.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
