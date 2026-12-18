import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { eraFacts, templateNarrative, type NamedEra, type Narrative } from "@/lib/eras/narrative";

const MODEL = "claude-opus-5-5";

const SYSTEM_PROMPT = `You write the text for a personal music timeline. A person's Spotify listening history has been split into "eras", and each era needs a short title phrase, a caption, and a line about what came next.

Style: minimalist and clean. Plain words, short sentences, second person ("you"). Observe; don't gush. No exclamation marks, no emoji, no hype, no metaphors about journeys or soundtracks, no "vibes". Prefer one precise detail over several general ones. Only say what the facts support; don't invent moods, genres, or events. Only call artists or songs new to the person, or discoveries, if playsByArtistsNewToYou is given: without it, the saved history is too short to know what they heard before.

Fields:
- phrase: 2 to 6 words naming the era, shown after the dates as "<dates>: <phrase>". Sentence case. It can name an artist or album, or describe the listening pattern (for example "Late nights, mostly NF" or "One album, on repeat"). Don't repeat the dates.
- blurb: one or two sentences, at most 30 words. Name at most two artists.
- transition: one sentence, at most 18 words, on how this era gave way to the next one. Use an empty string when there is no next era.

Tense: if the era is ongoing, write in the present tense; otherwise the past tense.

Numbers: if the era is ongoing, don't quote play counts or other totals. Its plays keep growing and this text isn't rewritten when they do, so any count goes stale within hours. Rough shares ("about a quarter") and rankings ("your most-played song") are fine.`;

const NarrativeSchema = z.object({
  phrase: z.string(),
  blurb: z.string(),
  transition: z.string(),
});

let client: Anthropic | null = null;
function getClient(): Anthropic {
  client ??= new Anthropic();
  return client;
}

/** Asks Claude for one era's text. Returns null on refusal or unparseable output. */
async function generateNarrative(facts: ReturnType<typeof eraFacts>): Promise<Narrative | null> {
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(NarrativeSchema) },
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: `Facts for this era:\n${JSON.stringify(facts, null, 2)}` }],
  });
  if (response.stop_reason === "refusal" || !response.parsed_output) return null;
  const out = response.parsed_output;
  return {
    title: `${facts.dates}: ${out.phrase.trim().replace(/[.!]+$/, "")}`,
    blurb: out.blurb.trim(),
    transition: out.transition.trim() || null,
  };
}

type EraRow = typeof schema.eras.$inferSelect;

/** Loads every stored era (oldest first) with artist, track, and album names filled in. */
async function loadNamedEras(): Promise<{ rows: EraRow[]; named: NamedEra[] }> {
  const rows = await db.select().from(schema.eras).orderBy(asc(schema.eras.startDate));
  const artistIds = [...new Set(rows.flatMap((r) => r.topArtists.map((a) => a.id)))];
  const trackIds = [...new Set(rows.flatMap((r) => r.topTracks.slice(0, 5).map((t) => t.id)))];
  const albumIds = [
    ...new Set(rows.map((r) => (r.features as { topAlbum?: { id: string } | null }).topAlbum?.id).filter((id): id is string => !!id)),
  ];

  const [artists, tracks, albums] = await Promise.all([
    artistIds.length
      ? db.select({ id: schema.artists.id, name: schema.artists.name }).from(schema.artists).where(inArray(schema.artists.id, artistIds))
      : [],
    trackIds.length
      ? db
          .select({ id: schema.tracks.id, name: schema.tracks.name, artist: schema.artists.name })
          .from(schema.tracks)
          .leftJoin(schema.trackArtists, sql`${schema.trackArtists.trackId} = ${schema.tracks.id} and ${schema.trackArtists.position} = 0`)
          .leftJoin(schema.artists, eq(schema.artists.id, schema.trackArtists.artistId))
          .where(inArray(schema.tracks.id, trackIds))
      : [],
    albumIds.length
      ? db.select({ id: schema.albums.id, name: schema.albums.name }).from(schema.albums).where(inArray(schema.albums.id, albumIds))
      : [],
  ]);
  const artistName = new Map(artists.map((a) => [a.id, a.name]));
  const track = new Map(tracks.map((t) => [t.id, t]));
  const albumName = new Map(albums.map((a) => [a.id, a.name]));

  const named = rows.map((r): NamedEra => {
    const f = r.features as {
      ongoing?: boolean;
      weeks: number;
      totalPlays: number;
      topAlbum: { id: string; share: number } | null;
      oneAlbumEra: boolean;
      listeningWindow: string;
      replayRatio: number;
      newArtistShare: number | null;
      similarityToPrevious: number | null;
    };
    return {
      startDate: r.startDate,
      endDate: r.endDate,
      ongoing: !!f.ongoing,
      weeks: f.weeks,
      totalPlays: f.totalPlays,
      topArtists: r.topArtists.map((a) => ({ name: artistName.get(a.id) ?? "Unknown artist", plays: a.plays })),
      topTracks: r.topTracks.slice(0, 5).map((t) => ({
        name: track.get(t.id)?.name ?? "Unknown song",
        artist: track.get(t.id)?.artist ?? null,
        plays: t.plays,
      })),
      oneAlbum: f.oneAlbumEra && f.topAlbum ? { name: albumName.get(f.topAlbum.id) ?? "one album", share: f.topAlbum.share } : null,
      listeningWindow: f.listeningWindow,
      replayRatio: f.replayRatio,
      newArtistShare: f.newArtistShare,
      similarityToPrevious: f.similarityToPrevious,
    };
  });
  return { rows, named };
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(items[i]);
      }
    }),
  );
  return results;
}

export type NarrateSummary = {
  eras: number;
  alreadyWritten: number;
  written: number;
  fallback: number;
  skipped: number; // over the per-run limit; picked up next run
  errors: string[];
};

/**
 * Writes titles, blurbs, and transitions for eras that don't have Claude-written text yet
 * (matched by features hash). Claude's text is cached in `narratives`, so unchanged eras
 * are never sent again. Eras that fail get template text, which isn't cached, so they're
 * retried on the next run.
 */
export async function narrateEras(options: { limit?: number; concurrency?: number } = {}): Promise<NarrateSummary> {
  const { limit = Infinity, concurrency = 3 } = options;
  const { rows, named } = await loadNamedEras();
  const summary: NarrateSummary = { eras: rows.length, alreadyWritten: 0, written: 0, fallback: 0, skipped: 0, errors: [] };
  if (rows.length === 0) return summary;

  const cached = new Set(
    (
      await db
        .select({ h: schema.narratives.featuresHash })
        .from(schema.narratives)
        .where(inArray(schema.narratives.featuresHash, rows.map((r) => r.featuresHash)))
    ).map((n) => n.h),
  );
  const pending = rows.map((r, i) => ({ r, i })).filter(({ r }) => !cached.has(r.featuresHash));
  summary.alreadyWritten = rows.length - pending.length;
  const todo = pending.slice(0, Number.isFinite(limit) ? limit : undefined);
  summary.skipped = pending.length - todo.length;

  const canCallApi = !!process.env.ANTHROPIC_API_KEY;
  if (!canCallApi) summary.errors.push("ANTHROPIC_API_KEY is not set; using template text.");

  await mapWithConcurrency(todo, concurrency, async ({ r, i }) => {
    const era = named[i];
    const facts = eraFacts(era, named[i - 1] ?? null, named[i + 1] ?? null);
    let text: Narrative | null = null;
    if (canCallApi) {
      try {
        text = await generateNarrative(facts);
        if (!text) summary.errors.push(`${facts.dates}: model declined or returned no text`);
      } catch (err) {
        const msg = err instanceof Anthropic.APIError ? `API ${err.status}: ${err.message}` : String(err);
        summary.errors.push(`${facts.dates}: ${msg}`);
      }
    }

    if (text) {
      await db
        .insert(schema.narratives)
        .values({ featuresHash: r.featuresHash, ...text })
        .onConflictDoUpdate({
          target: schema.narratives.featuresHash,
          set: { title: text.title, blurb: text.blurb, transition: text.transition },
        });
      summary.written++;
    } else {
      text = templateNarrative(era, named[i + 1] ?? null);
      summary.fallback++;
    }
    await db.update(schema.eras).set(text).where(eq(schema.eras.id, r.id));
  });

  return summary;
}
