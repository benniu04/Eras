/**
 * Recomputes your eras from every saved play, writes titles for new or changed eras,
 * and prints them.
 *
 *   pnpm eras:rebuild               # rebuild + write titles with Claude
 *   pnpm eras:rebuild --no-narrate  # rebuild only (no API calls)
 */
import { asc, inArray } from "drizzle-orm";
import { closeDb, db, schema } from "@/db";
import { ERA_CONFIG } from "@/lib/eras/config";
import { rebuildEras } from "@/lib/eras/rebuild";
import { narrateEras } from "@/lib/narrate";
import { paintEras } from "@/lib/palette";

async function main() {
  const started = Date.now();
  const result = await rebuildEras();
  const { weeks, eras, discoveries, totalPlays, cachedNarratives } = result;

  console.log(`${totalPlays} plays → ${weeks.length} weeks → ${eras.length} eras, ${discoveries.length} discoveries`);
  if (totalPlays === 0) {
    console.log("No plays saved yet. Run the poller or `pnpm import:export` first.");
    return;
  }

  const ids = [...new Set([...eras.flatMap((e) => e.topArtists.map((a) => a.id)), ...discoveries.map((d) => d.artistId)])];
  const names = new Map(
    (await db.select({ id: schema.artists.id, name: schema.artists.name }).from(schema.artists).where(inArray(schema.artists.id, ids))).map(
      (a) => [a.id, a.name],
    ),
  );
  const name = (id: string) => names.get(id) ?? id;

  const paint = await paintEras({ limit: Infinity });
  console.log(`Colors: ${paint.extracted} new cover palettes`);
  for (const e of paint.errors) console.log(`   ! ${e}`);

  const skipNarrate = process.argv.includes("--no-narrate");
  if (!skipNarrate) {
    const n = await narrateEras();
    console.log(
      `Titles: ${n.alreadyWritten} unchanged, ${n.written} written by Claude` + (n.fallback ? `, ${n.fallback} used the template` : ""),
    );
    for (const e of n.errors) console.log(`   ! ${e}`);
  }
  const text = await db
    .select({ title: schema.eras.title, blurb: schema.eras.blurb, transition: schema.eras.transition })
    .from(schema.eras)
    .orderBy(asc(schema.eras.startDate));

  console.log("");
  eras.forEach((e, i) => {
    const f = e.features;
    const flags = [
      f.listeningWindow,
      f.oneAlbumEra ? "one-album era" : null,
      `replay ×${f.replayRatio.toFixed(1)}`,
      f.newArtistShare === null ? null : `${Math.round(f.newArtistShare * 100)}% new artists`,
      e.ongoing ? "ONGOING" : null,
    ].filter(Boolean);
    const t = text[i];
    console.log(`${i + 1}. ${t?.title ?? `${e.startDate} → ${e.endDate}`}`);
    if (t?.blurb) console.log(`   ${t.blurb}`);
    console.log(`   ${e.startDate} → ${e.endDate} · ${f.weeks} wk · ${f.totalPlays} plays`);
    console.log(`   ${e.topArtists.slice(0, 5).map((a) => name(a.id)).join(", ")}`);
    console.log(`   ${flags.join(" · ")}`);
    if (t?.transition) console.log(`   → ${t.transition}`);
  });

  if (discoveries.length) {
    console.log("\nDiscoveries:");
    for (const d of discoveries) console.log(`   ${name(d.artistId)} → defined era ${d.eraIndex + 1}`);
  }

  if (weeks.length < ERA_CONFIG.minEraWeeks * 2) {
    console.log(
      `\nOnly ${weeks.length} week(s) of listening so far. Eras need at least ${ERA_CONFIG.minEraWeeks} weeks each, ` +
        "so real eras will appear once more history builds up or your Spotify export is imported.",
    );
  }
  console.log(`\nSaved. ${cachedNarratives}/${eras.length} eras kept their existing titles. (${Date.now() - started} ms)`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closeDb);
