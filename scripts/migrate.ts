// Applies the committed migrations in drizzle/. Used instead of
// `drizzle-kit migrate`, which exits without printing what went wrong.
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { assertMigrationsApplied } from "./assertMigrationsApplied";

// Migrations need the direct connection, not the pooled one.
const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) {
  throw new Error("DATABASE_URL_UNPOOLED is not set. Migrations need it.");
}

const pool = new Pool({ connectionString: url });
const db = drizzle(pool);
await migrate(db, { migrationsFolder: "drizzle" });
await assertMigrationsApplied(db, "drizzle");
await pool.end();
console.log("Migrations applied");
