import { sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { readFileSync } from "node:fs";

/**
 * Drizzle's `migrate` only runs migrations newer than the latest one applied,
 * and silently skips the rest. That happens when branches reach a database out
 * of order. Throws if any migration in the folder is not recorded there; the
 * database may record others.
 */
export async function assertMigrationsApplied(
  db: PgDatabase<PgQueryResultHKT>,
  migrationsFolder: string,
) {
  const { rows } = (await db.execute(
    sql`select hash from drizzle.__drizzle_migrations`,
  )) as unknown as { rows: { hash: string }[] };
  const applied = new Set(rows.map((row) => row.hash));

  // In the same order as the journal, which has their names.
  const { entries } = JSON.parse(
    readFileSync(`${migrationsFolder}/meta/_journal.json`, "utf8"),
  ) as { entries: { tag: string }[] };
  const missing = readMigrationFiles({ migrationsFolder }).flatMap(
    ({ hash }, index) => (applied.has(hash) ? [] : [entries[index].tag]),
  );

  if (missing.length > 0) {
    throw new Error(
      `Not applied to this database: ${missing.join(", ")}. Either a newer migration was applied first, so it was skipped, or its file was edited after it was applied. ` +
        'See "Recovering from a skipped migration" in the README.',
    );
  }
}
