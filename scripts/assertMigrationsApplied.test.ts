import { PGlite } from "@electric-sql/pglite";
import { afterAll, describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { assertMigrationsApplied } from "./assertMigrationsApplied";

const root = mkdtempSync(path.join(tmpdir(), "migrations-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

type Migration = { tag: string; when: number };

/** A migrations folder as a branch would have it, one table per migration. */
async function branch(name: string, migrations: Migration[]) {
  const folder = path.join(root, name);
  await Bun.write(
    path.join(folder, "meta/_journal.json"),
    JSON.stringify({ entries: migrations }),
  );
  for (const { tag } of migrations) {
    await Bun.write(
      path.join(folder, `${tag}.sql`),
      `CREATE TABLE "${tag}" ();`,
    );
  }
  return folder;
}

/** Deploys each branch in turn to one empty database. */
async function deploy(...folders: string[]) {
  const db = drizzle(new PGlite());
  for (const migrationsFolder of folders) {
    await migrate(db, { migrationsFolder });
  }
  return db;
}

const shared = { tag: "0000_shared", when: 100 };

describe("assertMigrationsApplied", () => {
  test("rejects, naming a migration skipped as older than one applied", async () => {
    const other = await branch("later", [
      shared,
      { tag: "0001_later", when: 300 },
    ]);
    const mine = await branch("earlier", [
      shared,
      { tag: "0001_earlier", when: 200 },
    ]);
    const db = await deploy(other, mine);

    const error = await assertMigrationsApplied(db, mine).catch((e) => e);

    expect(error.message).toContain("0001_earlier");
    expect(error.message).not.toContain("0000_shared");
    expect(error.message).toContain(
      '"Recovering from a skipped migration" in the README',
    );
  });

  test("accepts a database that also has another branch's migrations", async () => {
    const other = await branch("first", [
      shared,
      { tag: "0001_first", when: 300 },
    ]);
    const mine = await branch("second", [
      shared,
      { tag: "0001_second", when: 400 },
    ]);
    const db = await deploy(other, mine);

    await assertMigrationsApplied(db, mine);
  });
});
