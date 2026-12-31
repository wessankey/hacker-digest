import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import path from "node:path";
import type { CommentSummary } from "../summary/schema";
import { createSummaryStore } from "./index";
import { summaries } from "./schema";

const client = new PGlite();
const db = drizzle(client);
const store = createSummaryStore(() => db);

const summary: CommentSummary = {
  summary: ["First.", "Second."],
  keyInsights: ["One", "Two", "Three"],
  sentiment: "neutral",
  justification: "Balanced.",
};

beforeAll(async () => {
  // The committed migrations, so that the tests run against the real schema.
  await migrate(db, {
    migrationsFolder: path.join(import.meta.dir, "../../../../drizzle"),
  });
});

afterAll(async () => {
  await client.close();
});

const rowFor = async (storyId: number) => {
  const rows = await db
    .select()
    .from(summaries)
    .where(eq(summaries.storyId, storyId));
  return rows[0];
};

describe("summary store", () => {
  test("reads back a saved summary", async () => {
    await store.saveSummary({
      storyId: 101,
      content: summary,
      model: "provider/model",
      commentCount: 7,
    });

    expect(await store.getSummary(101)).toEqual(summary);
  });

  test("stores the model, comment count and creation time", async () => {
    const before = Date.now();
    await store.saveSummary({
      storyId: 102,
      content: summary,
      model: "provider/model",
      commentCount: 42,
    });

    const row = await rowFor(102);
    expect(row).toEqual({
      storyId: 102,
      content: summary,
      model: "provider/model",
      commentCount: 42,
      createdAt: expect.any(Date),
    });
    // A minute of slack for any clock difference with the database.
    expect(Math.abs(row.createdAt.getTime() - before)).toBeLessThan(60_000);
  });

  test("returns nothing for a story without a summary", async () => {
    expect(await store.getSummary(999)).toBeUndefined();
  });

  test("keeps the first summary when a story is saved twice", async () => {
    const first = { storyId: 103, content: summary, model: "a/first" };
    await store.saveSummary({ ...first, commentCount: 1 });
    await store.saveSummary({
      storyId: 103,
      content: { ...summary, justification: "Later." },
      model: "b/second",
      commentCount: 2,
    });

    expect(await rowFor(103)).toMatchObject({ ...first, commentCount: 1 });
  });

  test("accepts a story ID too large for a 32-bit integer", async () => {
    expect(await store.getSummary(3_000_000_000)).toBeUndefined();
  });
});
