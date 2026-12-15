import { parseEnv } from "@neon/env";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import neonConfig from "../../neon";
import * as schema from "./schema";

// Pooled connection string (PgBouncer) for app traffic. Migrations use the unpooled one.
const { postgres } = parseEnv(neonConfig, ["DATABASE_URL"]);

/**
 * node-postgres pool, as Neon recommends for Vercel Fluid compute. attachDatabasePool
 * keeps a function instance alive long enough to close idle connections; outside
 * Vercel it does nothing.
 */
export const pool = new Pool({ connectionString: postgres.databaseUrl, max: 5 });
attachDatabasePool(pool);

export const db = drizzle(pool, { schema });
export { schema };

/** For scripts: close the pool so the process can exit. */
export async function closeDb(): Promise<void> {
  await pool.end();
}
