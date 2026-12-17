CREATE TABLE "era_playlists" (
	"features_hash" text PRIMARY KEY NOT NULL,
	"playlist_id" text NOT NULL,
	"url" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
