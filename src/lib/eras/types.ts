/** A play joined with the catalog data era detection needs. */
export type PlayRecord = {
  id: number;
  playedAt: Date;
  trackId: string;
  albumId: string | null;
  artistIds: string[]; // in credit order
  msPlayed: number | null;
};

export type WeekSummary = {
  weekStart: string; // YYYY-MM-DD, Monday in the configured timezone
  artistShares: Record<string, number>; // normalized to sum 1
  totalPlays: number;
  hourHistogram: number[]; // 24 bins, local time
  replayRatio: number; // plays / distinct tracks
};

export type EraSegment = { weeks: WeekSummary[] };
