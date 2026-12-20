# Eras

Eras turns your Spotify listening history into a timeline of "eras": stretches of weeks where you listened to a similar mix of artists. Each era gets a short title and caption written by Claude, a color palette taken from its album covers, and the songs and artists that defined it.

It is a single-user app: only the Spotify account you set in `ALLOWED_SPOTIFY_ID` can sign in.

## Pages

- **`/`**: the timeline. One chapter per era, with its title, caption, top artists, weekly listening chart, the first song you played from it, and a line on how it gave way to the next.
- **`/week`**: your last seven days drawn as a record, one groove per day and the time of day running around it. Point at a play to see it and every other play of that song; click to play it.
- **`/compare`**: your last 8 weeks, through today, next to the same stretch a year ago: album covers, top songs and artists, how much of your listening is shared, which artists came and went, and how your listening hours shifted.
- **`/poster/[year]`**: a printable poster of a year's eras. `/poster` opens the latest year.

Songs play in the browser through the Spotify Web Playback SDK, which needs Spotify Premium. Without it, songs fall back to Spotify's 30-second preview when one exists.

## How it works

1. **Collecting plays.** Spotify's API only returns your last 50 plays, so an external cron service ([cron-job.org](https://cron-job.org)) calls `/api/ingest/poll` every 20 minutes to save new ones. Older history comes from Spotify's "Extended streaming history" export, which you import once (see below). Plays under 30 seconds are skipped.
2. **Finding eras.** Plays are grouped into weeks, using your time zone (`ERAS_TIMEZONE`). Each week becomes a vector of artist shares. The segmenter keeps a slowly decaying average of the current era's mix and starts a new era when two weeks in a row look different from it. Eras shorter than 3 active weeks merge into their most similar neighbor. The thresholds are in `src/lib/eras/config.ts`.
3. **Writing and coloring.** New or changed eras get a title, caption and transition line from Claude (`src/lib/narrate.ts`), and colors taken from their album art. Text that was already written is kept unless the era's facts change. If `ANTHROPIC_API_KEY` isn't set, eras get plain template text instead.
4. **Rebuilding.** A poll that saves new plays responds first, then redoes step 2 and colors the eras. Vercel Cron also calls `/api/eras/rebuild` every night at 08:00 UTC to redo steps 2 and 3, including the writing. Each run writes text for at most 20 eras; any left over are written on later runs.

## Stack

Next.js 16 (App Router), React 19, Tailwind CSS 4, Postgres on Neon with Drizzle ORM, the Anthropic SDK, and Vitest. Deployed on Vercel.

## Setup

### 1. Install

```bash
pnpm install
```

### 2. Create a Spotify app

In the [Spotify developer dashboard](https://developer.spotify.com/dashboard), create an app, enable the **Web API** and **Web Playback SDK**, and add these redirect URIs:

- `http://127.0.0.1:3000/api/auth/callback` for local development (Spotify doesn't accept `localhost`)
- `https://<your-domain>/api/auth/callback` for production

While the app is in development mode, add your Spotify account under **User Management**.

### 3. Set environment variables

```bash
cp .env.example .env
```

| Variable | What it is |
| --- | --- |
| `DATABASE_URL` | Pooled Neon connection string, used by the app |
| `DATABASE_URL_UNPOOLED` | Direct Neon connection string, used by migrations |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | From your Spotify app |
| `SPOTIFY_REDIRECT_URI` | One of the redirect URIs above |
| `ALLOWED_SPOTIFY_ID` | Your Spotify user id, the only account allowed to sign in. It's at the end of your profile link (`open.spotify.com/user/<id>`). |
| `CRON_SECRET` | Any long random string, for example from `openssl rand -hex 32`. Protects the poll and rebuild endpoints. |
| `ERAS_TIMEZONE` | IANA time zone used to split weeks, for example `America/Los_Angeles`. Defaults to UTC. |
| `ANTHROPIC_API_KEY` | Optional. Without it, eras get template text instead of Claude-written titles. |

With the Neon CLI, `neon env pull` fills in the database variables.

### 4. Create the database tables

```bash
pnpm db:migrate
```

### 5. Sign in

```bash
pnpm dev
```

Open http://127.0.0.1:3000 and sign in with Spotify. This saves the refresh token that the poller and import script use, so sign in once before running either.

### 6. Import your history (optional but recommended)

Without an import, Eras only knows about plays from when polling started. To include your full history:

1. Request **Extended streaming history** on Spotify's [Privacy page](https://www.spotify.com/account/privacy/). It can take a few weeks to arrive.
2. Unzip it and check what an import would do. This writes nothing and doesn't call Spotify:

   ```bash
   pnpm import:export ~/Downloads/"Spotify Extended Streaming History" --dry-run
   ```

   Plays the poller already saved are matched by track and time (within 10 seconds). If the dry run lists many polled plays that matched nothing, find out why before importing: they may be counted twice.

   Then import:

   ```bash
   pnpm import:export ~/Downloads/"Spotify Extended Streaming History"
   ```

   The import is safe to run more than once: plays already saved, by an import or by the poller, are skipped.

3. Build your eras:

   ```bash
   pnpm eras:rebuild               # rebuild and write titles with Claude
   pnpm eras:rebuild --no-narrate  # rebuild only, no API calls
   ```

## Deploying

1. Import the repo into Vercel and set the environment variables above. Set `SPOTIFY_REDIRECT_URI` to your production callback URL. `CRON_SECRET` must be set: Vercel Cron sends it with the nightly rebuild call, which is rejected without it.
2. Sign in once on the deployed site to store a refresh token.
3. Schedule polling with [cron-job.org](https://cron-job.org) (free). Create a cron job with:
   - **URL:** `https://<your-domain>/api/ingest/poll`
   - **Schedule:** every 20 minutes
   - **Request method** (under Advanced): POST
   - **Header:** `Authorization: Bearer <your CRON_SECRET>`
   - **Timeout:** 30 seconds, with failure alerts by email turned on

   Use **Test run** to check it: it should return `200` with `{"fetched":…,"inserted":…}`. A `401` means the header doesn't match `CRON_SECRET` in Vercel. Use your public production URL, not a `*-<team>.vercel.app` URL behind Vercel's login protection.

   Polling runs outside GitHub Actions because GitHub delays or drops scheduled runs and turns schedules off after 60 days without commits. The **Poll Spotify plays** workflow (`.github/workflows/poll.yml`) can still poll on demand from the Actions tab with **Run workflow**. It needs the repo secrets `ERAS_URL` (your deployment's base URL) and `CRON_SECRET`.

To trigger either job by hand:

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://<your-domain>/api/ingest/poll
curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://<your-domain>/api/eras/rebuild
```

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the dev server |
| `pnpm build` / `pnpm start` | Production build and server |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm typecheck` | TypeScript check |
| `pnpm lint` | ESLint |
| `pnpm db:generate` | Generate a migration after changing `src/db/schema.ts` |
| `pnpm db:migrate` | Apply migrations |
| `pnpm import:export <folder> [--dry-run]` | Import a Spotify extended streaming history export, or preview the import |
| `pnpm eras:rebuild [--no-narrate]` | Recompute eras, colors and titles locally |

## Project layout

```
src/
  app/              pages (/, /compare, /poster) and API routes
    api/auth/       Spotify sign-in, callback and sign-out
    api/ingest/     poll endpoint, called by cron-job.org
    api/eras/       nightly rebuild endpoint for Vercel Cron
    api/player/     access token for the in-browser player
  components/       timeline chapters, charts, player
  db/               Drizzle schema and connection
  lib/
    eras/           week building, era segmentation, discoveries
    ingest/         polling and track metadata
    narrate.ts      Claude-written era text
    palette.ts      album-art colors
scripts/            import and rebuild commands
drizzle/            SQL migrations
```
