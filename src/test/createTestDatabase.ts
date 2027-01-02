import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import path from "node:path";

/** An in-memory Postgres with the committed migrations applied. */
export async function createTestDatabase() {
  const client = new PGlite();
  const db = drizzle(client);
  await migrate(db, {
    migrationsFolder: path.join(import.meta.dir, "../../drizzle"),
  });
  return { db, close: () => client.close() };
}
