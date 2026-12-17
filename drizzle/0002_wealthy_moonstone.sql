-- Key era playlists by the era's start date (era ids change on every rebuild), and keep the
-- features hash as a record of which version of the era the songs came from.
ALTER TABLE "era_playlists" ADD COLUMN "start_date" text;--> statement-breakpoint
UPDATE "era_playlists" p SET "start_date" = e."start_date" FROM "eras" e WHERE e."features_hash" = p."features_hash";--> statement-breakpoint
-- A playlist whose era can no longer be found stays in Spotify; Eras just forgets it.
DELETE FROM "era_playlists" WHERE "start_date" IS NULL;--> statement-breakpoint
ALTER TABLE "era_playlists" DROP CONSTRAINT "era_playlists_pkey";--> statement-breakpoint
ALTER TABLE "era_playlists" ALTER COLUMN "start_date" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "era_playlists" ADD PRIMARY KEY ("start_date");--> statement-breakpoint
ALTER TABLE "era_playlists" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
