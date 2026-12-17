/**
 * Recognizes one listen saved by both the poller and a history export. Pure: no database access.
 *
 * Their timestamps differ. The export has the moment playback stopped, to the second. The
 * recently-played API has milliseconds, and its docs don't say whether it means the start or
 * the end, so a polled play can match either end of an exported one.
 */

/** How far apart the timestamps can be. Under half of the 30s minimum play, so repeats on a loop stay apart. */
export const MATCH_WINDOW_MS = 10_000;

type Listen = { trackId: string; playedAt: Date };
export type ExportedPlay = Listen & { msPlayed: number };
export type SavedPlay = Listen & { source: "export" | "poll" };

export type ImportPlan<E extends ExportedPlay> = {
  insert: E[];
  /** Saved by an earlier import. */
  alreadySaved: number;
  /** The same listen as a polled play. */
  alreadyPolled: number;
  /** The widest timestamp gap among those matches, to check the window against a real export. */
  widestGapMs: number;
  /** Polled plays inside the export's date range that matched nothing: possible duplicates. */
  unmatchedPolled: SavedPlay[];
};

const keyOf = (p: Listen) => `${p.trackId}@${p.playedAt.getTime()}`;

function byTrack<T extends Listen>(plays: T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const p of plays) {
    const list = out.get(p.trackId);
    if (list) list.push(p);
    else out.set(p.trackId, [p]);
  }
  return out;
}

const endGap = (e: Listen, p: Listen) => Math.abs(p.playedAt.getTime() - e.playedAt.getTime());
const startGap = (e: ExportedPlay, p: Listen) => Math.abs(p.playedAt.getTime() - (e.playedAt.getTime() - e.msPlayed));

/**
 * Pairs exported plays with polled ones, each used at most once, making as many pairs as
 * possible. Taking the closest isn't enough: on a loop one play ends as the next starts, so
 * a polled time fits two exported plays and a greedy choice can leave a duplicate behind.
 */
function pairPlays<E extends ExportedPlay, P extends Listen>(exported: E[], polled: P[]): Map<P, E> {
  const polledByTrack = byTrack(polled);
  const options = new Map<E, P[]>();
  for (const e of exported) {
    const near = (polledByTrack.get(e.trackId) ?? [])
      .filter((p) => endGap(e, p) <= MATCH_WINDOW_MS || startGap(e, p) <= MATCH_WINDOW_MS)
      .sort((a, b) => endGap(e, a) - endGap(e, b));
    if (near.length) options.set(e, near);
  }

  const pairs = new Map<P, E>();
  // Give `e` a partner, moving earlier pairs to their other option when that frees one up.
  const assign = (e: E, tried: Set<P>): boolean => {
    for (const p of options.get(e)!) {
      if (tried.has(p)) continue;
      tried.add(p);
      const holder = pairs.get(p);
      if (!holder || assign(holder, tried)) {
        pairs.set(p, e);
        return true;
      }
    }
    return false;
  };
  // Closest first, and a pair is only ever moved, never dropped, so an entry with exactly a
  // polled play's timestamp always gets a partner. It couldn't be inserted next to it anyway.
  const closestFirst = [...options].sort(([a, x], [b, y]) => endGap(a, x[0]) - endGap(b, y[0]));
  for (const [e] of closestFirst) assign(e, new Set());
  return pairs;
}

/** Decides which exported plays are new, given what's saved. Safe to repeat with the same export. */
export function planImport<E extends ExportedPlay>(entries: E[], saved: SavedPlay[]): ImportPlan<E> {
  const unique = new Map(entries.map((e) => [keyOf(e), e]));
  const savedKeys = new Set(saved.filter((p) => p.source === "export").map(keyOf));
  const fresh = [...unique.values()].filter((e) => !savedKeys.has(keyOf(e)));
  const polled = saved.filter((p) => p.source === "poll");

  const pairs = pairPlays(fresh, polled);
  const matched = new Set(pairs.values());

  let first = Infinity;
  let last = -Infinity;
  for (const e of unique.values()) {
    first = Math.min(first, e.playedAt.getTime());
    last = Math.max(last, e.playedAt.getTime());
  }

  return {
    insert: fresh.filter((e) => !matched.has(e)),
    alreadySaved: unique.size - fresh.length,
    alreadyPolled: pairs.size,
    widestGapMs: [...pairs].reduce((widest, [p, e]) => Math.max(widest, Math.min(endGap(e, p), startGap(e, p))), 0),
    unmatchedPolled: polled.filter((p) => !pairs.has(p) && p.playedAt.getTime() >= first && p.playedAt.getTime() <= last),
  };
}

/**
 * Drops newly polled plays that an import already saved. The poller asks for plays after the
 * newest saved one, so the only overlap is that play's end coming back with milliseconds added;
 * matching starts here would drop real repeats.
 */
export function withoutExported<P extends Listen>(polled: P[], exported: Listen[]): P[] {
  const unused = byTrack(exported);
  return polled.filter((p) => {
    const list = unused.get(p.trackId) ?? [];
    const i = list.findIndex((e) => endGap(e, p) <= MATCH_WINDOW_MS);
    if (i < 0) return true;
    list.splice(i, 1);
    return false;
  });
}
