const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "June", "July", "Aug", "Sept", "Oct", "Nov", "Dec"];

/** "2026-12-14" → "Dec 14". Plain string math, so no timezone can shift the day. */
export function shortDate(ymd: string): string {
  const [, m, d] = ymd.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

/** "2026-12-14" → "Dec 14, 2026". */
export function longDate(ymd: string): string {
  return `${shortDate(ymd)}, ${ymd.slice(0, 4)}`;
}

/** An instant as a calendar date in `timeZone`, e.g. "2026-12-14". */
export function localYmd(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

/** An instant as "Dec 14, 2026 at 3:12 pm" in `timeZone`. */
export function dateTime(iso: string, timeZone: string): string {
  const time = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" })
    .format(new Date(iso))
    .replace(/\s*(AM|PM)$/, (_, x: string) => " " + x.toLowerCase());
  return `${longDate(localYmd(iso, timeZone))} at ${time}`;
}
