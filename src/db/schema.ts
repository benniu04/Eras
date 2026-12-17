import {
  pgTable,
  text,
  integer,
  timestamp,
  jsonb,
  primaryKey,
  unique,
  serial,
  index,
} from "drizzle-orm/pg-core";

/** Swatches extracted from cover art (node-vibrant names), as hex strings. */
export type Palette = {
  vibrant?: string;
  darkVibrant?: string;
  lightVibrant?: string;
  muted?: string;
  darkMuted?: string;
  lightMuted?: string;
};

export const artists = pgTable("artists", {
  id: text("id").primaryKey(), // Spotify artist id
  name: text("name").notNull(),
  imageUrl: text("image_url"),
  genres: jsonb("genres").$type<string[]>(),
});

export const albums = pgTable("albums", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  imageUrl: text("image_url"),
  palette: jsonb("palette").$type<Palette>(),
});

export const tracks = pgTable("tracks", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  albumId: text("album_id").references(() => albums.id),
  durationMs: integer("duration_ms"),
  previewUrl: text("preview_url"),
});

export const trackArtists = pgTable(
  "track_artists",
  {
    trackId: text("track_id").notNull().references(() => tracks.id),
    artistId: text("artist_id").notNull().references(() => artists.id),
    position: integer("position").notNull(),
  },
  (t) => [primaryKey({ columns: [t.trackId, t.artistId] })],
);

export const plays = pgTable(
  "plays",
  {
    id: serial("id").primaryKey(),
    playedAt: timestamp("played_at", { withTimezone: true }).notNull(),
    trackId: text("track_id").notNull().references(() => tracks.id),
    msPlayed: integer("ms_played"),
    source: text("source", { enum: ["export", "poll"] }).notNull(),
  },
  (t) => [unique("plays_played_at_track").on(t.playedAt, t.trackId), index("plays_played_at_idx").on(t.playedAt)],
);

export const spotifyAuth = pgTable("spotify_auth", {
  userId: text("user_id").primaryKey(),
  refreshToken: text("refresh_token").notNull(),
  accessToken: text("access_token"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
});

export const weeks = pgTable("weeks", {
  weekStart: text("week_start").primaryKey(), // YYYY-MM-DD (Monday, local tz)
  artistShares: jsonb("artist_shares").$type<Record<string, number>>().notNull(),
  totalPlays: integer("total_plays").notNull(),
  hourHistogram: jsonb("hour_histogram").$type<number[]>().notNull(),
  replayRatio: jsonb("replay_ratio").$type<number>().notNull(),
});

export const eras = pgTable("eras", {
  id: serial("id").primaryKey(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  topArtists: jsonb("top_artists").$type<{ id: string; plays: number }[]>().notNull(),
  topTracks: jsonb("top_tracks").$type<{ id: string; plays: number }[]>().notNull(),
  features: jsonb("features").$type<Record<string, unknown>>().notNull(),
  featuresHash: text("features_hash").notNull(),
  title: text("title"),
  blurb: text("blurb"),
  transition: text("transition"),
  palette: jsonb("palette").$type<Palette>(),
  firstPlayId: integer("first_play_id").references(() => plays.id),
});

export const narratives = pgTable("narratives", {
  featuresHash: text("features_hash").primaryKey(),
  title: text("title").notNull(),
  blurb: text("blurb").notNull(),
  transition: text("transition"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const discoveries = pgTable("discoveries", {
  artistId: text("artist_id").primaryKey().references(() => artists.id),
  firstPlayId: integer("first_play_id").notNull().references(() => plays.id),
  eraId: integer("era_id").notNull().references(() => eras.id),
});

/**
 * Spotify playlists made from an era. Keyed by the era's start date, which survives rebuilds
 * (era ids don't); contentHash records the songs, name and description last sent to Spotify.
 * Its column is still called features_hash, from when it held the era's features hash.
 */
export const eraPlaylists = pgTable("era_playlists", {
  startDate: text("start_date").primaryKey(),
  playlistId: text("playlist_id").notNull(),
  url: text("url").notNull(),
  contentHash: text("features_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
