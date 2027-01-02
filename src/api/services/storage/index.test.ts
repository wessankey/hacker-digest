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
import { maxDuration } from "@/app/page";
import { CLAIM_SECONDS, createSummaryStore, type NewSummary } from "./index";
import { summaries, summaryClaims } from "./schema";

const migrationsFolder = path.join(import.meta.dir, "../../../../drizzle");

const newSummary = (
  storyId: number,
  overrides: Partial<NewSummary> = {},
): NewSummary => ({
  storyId,
  content: commentSummary,
  model: "provider/model",
  commentCount: 7,
  storyCommentCount: 9,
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
/** Its claims have expired by the next query, as if its request had crashed. */
const crashing = createSummaryStore(() => db, 0);

const claim = async (storyId: number, from = store) => {
  const token = await from.claimStory(storyId);
  if (!token) throw new Error(`Story ${storyId} is already claimed`);
  return token;
};

/** Saves a summary as a request does: claim, save, release. */
const save = async (summary: NewSummary) => {
  const token = await claim(summary.storyId);
  const saved = await store.saveSummary(summary, token);
  await store.releaseClaim(summary.storyId, token);
  return saved;
};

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
  test("reads back a saved summary", async () => {
    await save(newSummary(101));

    expect(await store.getSummary(101)).toEqual({
      content: commentSummary,
      storyCommentCount: 9,
    });
  });

  test("stores the model, comment count, tokens, cost and creation time", async () => {
    const before = Date.now();
    await save(newSummary(102, { commentCount: 42 }));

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
    await save(newSummary(104, unknown));

    expect(await rowFor(104)).toMatchObject(unknown);
  });

  test("returns nothing for a story without a summary", async () => {
    expect(await store.getSummary(999)).toBeUndefined();
  });

  test("falls back to the comments sent when the story's total is unknown", async () => {
    await save(newSummary(110, { commentCount: 60, storyCommentCount: null }));

    expect((await store.getSummary(110))?.storyCommentCount).toBe(60);
  });

  test("replaces an existing summary, with all of its record", async () => {
    await save(newSummary(103, { model: "a/first" }));
    await db
      .update(summaries)
      .set({ createdAt: new Date("2026-01-01T00:00:00Z") })
      .where(eq(summaries.storyId, 103));
    const second = newSummary(103, {
      content: { ...commentSummary, summary: ["Later."] },
      model: "b/second",
      commentCount: 80,
      storyCommentCount: 90,
      inputTokens: null,
      outputTokens: 1,
      reasoningTokens: 2,
      costUsd: "0.5",
    });

    expect(await save(second)).toBe(true);

    const row = await rowFor(103);
    expect(row).toEqual({ ...second, createdAt: expect.any(Date) });
    expect(row.createdAt.getTime()).toBeGreaterThan(Date.parse("2026-01-02"));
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

      await save(newSummary(replacedId));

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
      await save(newSummary(id, { content: broken }));
      expect(await store.getSummary(id)).toBeUndefined();

      await save(newSummary(id));

      expect((await store.getSummary(id))?.content).toEqual(commentSummary);
    },
  );

  test("accepts a story ID too large for a 32-bit integer", async () => {
    expect(await store.getSummary(3_000_000_000)).toBeUndefined();
  });
});

describe("claims", () => {
  // A second instance of the app, which shares only the database.
  const other = createSummaryStore(() => db);

  test("gives a story to one of several simultaneous requests", async () => {
    const tokens = await Promise.all(
      [store, other, store, other].map((each) => each.claimStory(301)),
    );

    expect(tokens.filter(Boolean)).toHaveLength(1);
    expect(await other.isClaimed(301)).toBe(true);
    expect(await other.isClaimed(302)).toBe(false);
    expect(await other.claimStory(302)).toBeString();
  });

  test("can be made again after a release", async () => {
    const first = await claim(303);

    await store.releaseClaim(303, first);

    expect(await store.isClaimed(303)).toBe(false);
    expect(await claim(303, other)).not.toBe(first);
  });

  test("outlast the page's time limit, by the database's clock", async () => {
    await claim(304);

    const [row] = await db
      .select({
        seconds: sql<string>`extract(epoch from ${summaryClaims.expiresAt} - now())`,
      })
      .from(summaryClaims)
      .where(eq(summaryClaims.storyId, 304));
    expect(Number(row.seconds)).toBeGreaterThan(maxDuration);
    expect(Number(row.seconds)).toBeLessThanOrEqual(CLAIM_SECONDS);
  });

  test("can be taken over once expired, by only one request", async () => {
    await claim(305, crashing);
    expect(await store.isClaimed(305)).toBe(false);

    const tokens = await Promise.all(
      [store, other].map((each) => each.claimStory(305)),
    );

    expect(tokens.filter(Boolean)).toHaveLength(1);
  });

  test("taken over leave the old holder unable to save or release", async () => {
    const stale = await claim(306, crashing);
    const current = await claim(306, other);

    expect(await crashing.saveSummary(newSummary(306), stale)).toBe(false);
    expect(await store.getSummary(306)).toBeUndefined();
    await crashing.releaseClaim(306, stale);
    expect(await store.isClaimed(306)).toBe(true);

    expect(
      await other.saveSummary(newSummary(306, { model: "b/new" }), current),
    ).toBe(true);
    expect(
      await crashing.saveSummary(newSummary(306, { model: "a/old" }), stale),
    ).toBe(false);
    expect(await rowFor(306)).toMatchObject({ model: "b/new" });
  });

  test("released leave the holder unable to save", async () => {
    const token = await claim(307);
    await store.releaseClaim(307, token);

    expect(await store.saveSummary(newSummary(307), token)).toBe(false);
  });

  describe("made by a statement whose response is lost", () => {
    const lost = new Error("connection reset");
    /** Runs the insert, then fails as if the response never arrived. */
    const losingInserts = (database: object) =>
      createSummaryStore(
        () =>
          ({
            insert: () => ({
              values: (values: typeof summaryClaims.$inferInsert) => ({
                onConflictDoUpdate: () => ({
                  returning: async () => {
                    await db.insert(summaryClaims).values(values);
                    throw lost;
                  },
                }),
              }),
            }),
            ...database,
          }) as unknown as typeof db,
      );

    test("are released, and the error is passed on", async () => {
      const unlucky = losingInserts({ delete: db.delete.bind(db) });

      await expect(unlucky.claimStory(310)).rejects.toBe(lost);

      expect(await store.isClaimed(310)).toBe(false);
    });

    test("pass on the same error when they can't be released", async () => {
      const unlucky = losingInserts({
        delete: () => {
          throw new Error("still down");
        },
      });

      await expect(unlucky.claimStory(311)).rejects.toBe(lost);

      expect(await store.isClaimed(311)).toBe(true);
    });
  });

  test("on one story don't allow saving another's summary", async () => {
    const token = await claim(308);

    expect(await store.saveSummary(newSummary(309), token)).toBe(false);
  });
});

describe("migrations", () => {
  test("keep existing summaries, with unknown tokens, cost and story total", async () => {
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
          storyCommentCount: null,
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
