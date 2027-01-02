import type { CommentSummary } from "@/api/services/summary/schema";
import { commentSummary } from "@/mock/summary";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createSummaryStore, type NewSummary } from "./index";
import { summaries } from "./schema";

const migrationsFolder = path.join(import.meta.dir, "../../../../drizzle");

const newSummary = (
  storyId: number,
  overrides: Partial<NewSummary> = {},
): NewSummary => ({
  storyId,
  content: commentSummary,
  model: "provider/model",
  commentCount: 7,
  inputTokens: 1200,
  outputTokens: 345,
  reasoningTokens: 300,
  costUsd: "0.0045405",
  ...overrides,
});

const firstContent = {
  summary: ["An old paragraph."],
  keyInsights: ["An old insight."],
  sentiment: "neutral",
  justification: "Balanced.",
};

/** The format of WES-40, without sentiment, paraphrases or named sides. */
const wes40Content = {
  summary: ["A WES-40 paragraph."],
  keyInsights: [{ text: "A WES-40 insight.", commentIds: [1, 2] }],
  disagreements: [
    {
      question: "Which is better?",
      sides: [{ argument: "This one." }, { argument: "That one." }],
    },
  ],
};

/** A row written in an earlier format, the first one by default. */
const insertOldRow = (
  database: typeof db,
  storyId: number,
  content: object = firstContent,
) =>
  database.execute(sql`
    INSERT INTO summaries (story_id, content, model, created_at, comment_count)
    VALUES (${storyId}, ${JSON.stringify(content)}::jsonb, 'old/model',
      '2026-01-01T00:00:00Z', 3)
  `);

const client = new PGlite();
const db = drizzle(client);
const store = createSummaryStore(() => db);

beforeAll(async () => {
  // The committed migrations, so that the tests run against the real schema.
  await migrate(db, { migrationsFolder });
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
  test("reads back a saved summary with its model, comment count and age", async () => {
    const before = Date.now();
    await store.saveSummary(newSummary(101, { commentCount: 42 }));

    const record = await store.getSummary(101);
    expect(record).toEqual({
      content: commentSummary,
      model: "provider/model",
      commentCount: 42,
      createdAt: expect.any(Date),
    });
    // A minute of slack for any clock difference with the database.
    expect(Math.abs(record!.createdAt.getTime() - before)).toBeLessThan(60_000);
  });

  test("stores the model, comment count, tokens, cost and creation time", async () => {
    const before = Date.now();
    await store.saveSummary(newSummary(102, { commentCount: 42 }));

    const row = await rowFor(102);
    expect(row).toEqual({
      ...newSummary(102, { commentCount: 42 }),
      createdAt: expect.any(Date),
    });
    // A minute of slack for any clock difference with the database.
    expect(Math.abs(row.createdAt.getTime() - before)).toBeLessThan(60_000);
  });

  test("stores unknown tokens and cost as null", async () => {
    const unknown = {
      inputTokens: null,
      outputTokens: null,
      reasoningTokens: null,
      costUsd: null,
    };
    await store.saveSummary(newSummary(104, unknown));

    expect(await rowFor(104)).toMatchObject(unknown);
  });

  test("returns nothing for a story without a summary", async () => {
    expect(await store.getSummary(999)).toBeUndefined();
  });

  test("keeps the first summary when a story is saved twice", async () => {
    await store.saveSummary(newSummary(103, { model: "a/first" }));
    await store.saveSummary(
      newSummary(103, {
        content: { ...commentSummary, summary: ["Later."] },
        model: "b/second",
        commentCount: 2,
      }),
    );

    expect(await rowFor(103)).toMatchObject(
      newSummary(103, { model: "a/first" }),
    );
  });

  describe.each<[string, number, number, object]>([
    ["first", 105, 106, firstContent],
    ["WES-40", 108, 109, wes40Content],
  ])("given a summary in the %s format", (_, id, replacedId, content) => {
    test("treats it as none", async () => {
      await insertOldRow(db, id, content);

      expect(await store.getSummary(id)).toBeUndefined();
    });

    test("replaces it, with all of its record", async () => {
      await insertOldRow(db, replacedId, content);

      await store.saveSummary(newSummary(replacedId));

      const row = await rowFor(replacedId);
      expect(row).toEqual({
        ...newSummary(replacedId),
        createdAt: expect.any(Date),
      });
      expect(row.createdAt.getTime()).toBeGreaterThan(Date.parse("2026-01-02"));
      expect((await store.getSummary(replacedId))?.content).toEqual(
        commentSummary,
      );
    });
  });

  test.each<[string, number, CommentSummary]>([
    [
      "a disagreement with one side",
      201,
      {
        ...commentSummary,
        disagreements: [
          {
            question: "Why?",
            sides: [{ name: "Side", argument: "So.", commentIds: [1] }],
          },
        ],
      },
    ],
    ["no paragraphs", 202, { ...commentSummary, summary: [] }],
  ])(
    "replaces any summary it can't read, such as one with %s",
    async (_, id, broken) => {
      await store.saveSummary(newSummary(id, { content: broken }));
      expect(await store.getSummary(id)).toBeUndefined();

      await store.saveSummary(newSummary(id));

      expect((await store.getSummary(id))?.content).toEqual(commentSummary);
    },
  );

  test("doesn't overwrite a summary saved while replacing an old one", async () => {
    await store.saveSummary(newSummary(107, { model: "a/winner" }));
    // A store that read the old row just before the winner replaced it.
    const behind = createSummaryStore(
      () =>
        ({
          select: () => ({
            from: () => ({ where: async () => [{ content: firstContent }] }),
          }),
          insert: db.insert.bind(db),
        }) as unknown as typeof db,
    );

    await behind.saveSummary(newSummary(107, { model: "b/loser" }));

    expect(await rowFor(107)).toMatchObject({ model: "a/winner" });
  });

  test("accepts a story ID too large for a 32-bit integer", async () => {
    expect(await store.getSummary(3_000_000_000)).toBeUndefined();
  });
});

describe("saved sentiments", () => {
  const withSentiment = (label: "positive" | "neutral" | "negative") => ({
    content: { ...commentSummary, sentiment: { label, reason: "So." } },
  });

  test("reads those of several stories in one query, leaving out the rest", async () => {
    await store.saveSummary(newSummary(301, withSentiment("negative")));
    await store.saveSummary(newSummary(302, withSentiment("neutral")));
    await store.saveSummary(newSummary(303, withSentiment("positive")));
    await insertOldRow(db, 304);
    await insertOldRow(db, 305, wes40Content);
    let queries = 0;
    const counting = createSummaryStore(() => {
      queries++;
      return db;
    });

    // 303 isn't asked for, and 399 has no summary.
    const sentiments = await counting.getSentiments([301, 302, 304, 305, 399]);

    expect(sentiments).toEqual(
      new Map([
        [301, "negative"],
        [302, "neutral"],
      ]),
    );
    expect(queries).toBe(1);
  });

  test("needs no database when there are no stories", async () => {
    const unavailable = createSummaryStore(() => {
      throw new Error("no database");
    });

    expect(await unavailable.getSentiments([])).toEqual(new Map());
  });
});

describe("migrations", () => {
  test("keep existing summaries, with unknown tokens and cost", async () => {
    const folder = await mkdtemp(path.join(tmpdir(), "migrations-"));
    const client = new PGlite();
    const database = drizzle(client);
    try {
      // The database as it was when it had only the first migration.
      await cp(migrationsFolder, folder, { recursive: true });
      const journalPath = path.join(folder, "meta/_journal.json");
      const journal = JSON.parse(await readFile(journalPath, "utf8"));
      journal.entries = journal.entries.slice(0, 1);
      await writeFile(journalPath, JSON.stringify(journal));
      await migrate(database, { migrationsFolder: folder });
      await insertOldRow(database, 1);

      await migrate(database, { migrationsFolder });

      expect(await database.select().from(summaries)).toEqual([
        {
          storyId: 1,
          content: firstContent as unknown as CommentSummary,
          model: "old/model",
          createdAt: new Date("2026-01-01T00:00:00Z"),
          commentCount: 3,
          inputTokens: null,
          outputTokens: null,
          reasoningTokens: null,
          costUsd: null,
        },
      ]);
    } finally {
      await client.close();
      await rm(folder, { recursive: true, force: true });
    }
    // Starting a second database is slow on a busy machine.
  }, 30_000);
});
