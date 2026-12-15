import { eq, inArray, isNull, and } from "drizzle-orm";
import { Vibrant } from "node-vibrant/node";
import { db, schema } from "@/db";
import type { Palette } from "@/db/schema";

/** Downloads a cover and pulls its six swatches. */
export async function extractPalette(imageUrl: string): Promise<Palette> {
  const res = await fetch(imageUrl);
  if (!res.ok) throw new Error(`cover fetch ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const p = await Vibrant.from(buf).getPalette();
  return {
    vibrant: p.Vibrant?.hex,
    darkVibrant: p.DarkVibrant?.hex,
    lightVibrant: p.LightVibrant?.hex,
    muted: p.Muted?.hex,
    darkMuted: p.DarkMuted?.hex,
    lightMuted: p.LightMuted?.hex,
  };
}

export type PaintSummary = { eras: number; extracted: number; errors: string[] };

/**
 * Gives every era the palette of its most-played album. Album palettes are saved on the
 * album row, so each cover is downloaded once, ever. Rebuilds replace era rows, so this
 * runs after every rebuild; it only downloads covers it hasn't seen.
 */
export async function paintEras({ limit = 40 } = {}): Promise<PaintSummary> {
  const rows = await db
    .select({ id: schema.eras.id, features: schema.eras.features })
    .from(schema.eras);
  const albumOf = new Map(
    rows.map((r) => [r.id, (r.features as { topAlbum?: { id: string } | null }).topAlbum?.id ?? null]),
  );
  const albumIds = [...new Set([...albumOf.values()].filter((x): x is string => !!x))];
  const summary: PaintSummary = { eras: rows.length, extracted: 0, errors: [] };
  if (albumIds.length === 0) return summary;

  const missing = await db
    .select({ id: schema.albums.id, imageUrl: schema.albums.imageUrl })
    .from(schema.albums)
    .where(and(inArray(schema.albums.id, albumIds), isNull(schema.albums.palette)));

  for (const album of missing.slice(0, limit)) {
    if (!album.imageUrl) continue;
    try {
      const palette = await extractPalette(album.imageUrl);
      await db.update(schema.albums).set({ palette }).where(eq(schema.albums.id, album.id));
      summary.extracted++;
    } catch (err) {
      summary.errors.push(`album ${album.id}: ${String(err)}`);
    }
  }

  const palettes = await db
    .select({ id: schema.albums.id, palette: schema.albums.palette })
    .from(schema.albums)
    .where(inArray(schema.albums.id, albumIds));
  const byAlbum = new Map(palettes.map((a) => [a.id, a.palette]));
  for (const [eraId, albumId] of albumOf) {
    const palette = albumId ? byAlbum.get(albumId) : null;
    if (palette) await db.update(schema.eras).set({ palette }).where(eq(schema.eras.id, eraId));
  }
  return summary;
}
