import "dotenv/config";
import { defineConfig } from "drizzle-kit";

// Migrations need a direct (unpooled) connection: PgBouncer's transaction mode
// doesn't support the session state migration tools rely on.
const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) throw new Error("DATABASE_URL_UNPOOLED is not set. Run `neon env pull`.");

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url },
});
