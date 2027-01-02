import { neon } from "@neondatabase/serverless";
import { and, eq, getTableColumns, gt, lte, sql, type SQL } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { CommentSummary, commentSummarySchema } from "../summary/schema";
import { mockStore } from "./mockStore";
import { summaries, summaryClaims } from "./schema";

/**
 * Just over the page's `maxDuration` of 300 seconds, so that a claim can't
 * expire while the request that made it is still running.
 */
export const CLAIM_SECONDS = 310;

/** What writing a summary used and cost. Null where unknown. */
export type SummaryUsage = {
  inputTokens: number | null;
  outputTokens: number | null;
  reasoningTokens: number | null;
  costUsd: string | null;
};

export type NewSummary = SummaryUsage & {
  storyId: number;
  content: CommentSummary;
  model: string;
  /** The number of comments sent to the model. */
  commentCount: number;
  /** Hacker News's own total for the story. */
  storyCommentCount: number | null;
};

export type SavedSummary = {
  content: CommentSummary;
  /**
   * Hacker News's total for the story when the summary was made. For a summary
   * saved before that was recorded, the number of comments sent to the model.
   */
  storyCommentCount: number;
};

/**
 * Before generating a summary, a request claims its story. Claims are kept in
 * the database, so they hold across every instance of the app.
 */
export type SummaryStore = {
  /** Resolves to nothing for a summary that isn't in the current format. */
  getSummary: (storyId: number) => Promise<SavedSummary | undefined>;
  /**
   * Resolves to a token for the claim, or to nothing while another request
   * holds one.
   */
  claimStory: (storyId: number) => Promise<string | undefined>;
  isClaimed: (storyId: number) => Promise<boolean>;
  /** Does nothing if the claim has passed to another request. */
  releaseClaim: (storyId: number, token: string) => Promise<void>;
  /**
   * Saves the summary over any the story already has. Resolves to false, saving
   * nothing, if the claim has been released or has passed to another request.
   */
  saveSummary: (summary: NewSummary, token: string) => Promise<boolean>;
};

const summaryColumns = Object.entries(getTableColumns(summaries));

/** Every column but the key, taken from the row that couldn't be inserted. */
const replacementColumns = Object.fromEntries(
  summaryColumns
    .filter(([key]) => key !== "storyId")
    .map(([key, column]) => [key, sql.raw(`excluded."${column.name}"`)]),
);

/** The summary's whole row, as columns to select. */
function toSelection(summary: NewSummary) {
  const row = new Map<string, unknown>(Object.entries(summary));
  return Object.fromEntries(
    summaryColumns.map(([key, column]) => {
      const value =
        key === "createdAt"
          ? sql`now()`
          : // Postgres can't infer the type of a selected parameter.
            sql`${sql.param(row.get(key), column)}::${sql.raw(column.getSQLType())}`;
      return [key, value.as(column.name)];
    }),
  ) as Record<keyof typeof summaries.$inferSelect, SQL.Aliased>;
}

// Claiming, saving and releasing are each a single statement: over Neon's HTTP
// driver every query is its own request, so no transaction or lock can span two.
export function createSummaryStore(
  getDatabase: () => PgDatabase<PgQueryResultHKT>,
  claimSeconds = CLAIM_SECONDS,
): SummaryStore {
  const heldWith = (storyId: number, token: string) =>
    and(eq(summaryClaims.storyId, storyId), eq(summaryClaims.token, token));

  const releaseClaim = async (storyId: number, token: string) => {
    await getDatabase().delete(summaryClaims).where(heldWith(storyId, token));
  };

  return {
    async getSummary(storyId) {
      const [row] = await getDatabase()
        .select({
          content: summaries.content,
          storyCommentCount: summaries.storyCommentCount,
          commentCount: summaries.commentCount,
        })
        .from(summaries)
        .where(eq(summaries.storyId, storyId));
      const content = commentSummarySchema.safeParse(row?.content).data;
      if (!content) return undefined;

      return {
        content,
        storyCommentCount: row.storyCommentCount ?? row.commentCount,
      };
    },

    async claimStory(storyId) {
      const token = crypto.randomUUID();
      const insert = getDatabase()
        .insert(summaryClaims)
        .values({
          storyId,
          token,
          expiresAt: sql`now() + make_interval(secs => ${claimSeconds})`,
        })
        .onConflictDoUpdate({
          target: summaryClaims.storyId,
          set: {
            token: sql`excluded.token`,
            expiresAt: sql`excluded.expires_at`,
          },
          setWhere: lte(summaryClaims.expiresAt, sql`now()`),
        })
        .returning({ token: summaryClaims.token });
      try {
        const claims = await insert;
        return claims.length > 0 ? token : undefined;
      } catch (error) {
        // The claim may have been made and only the response lost. Nobody else
        // knows its token, so it would block the story until it expired.
        await releaseClaim(storyId, token).catch(() => {});
        throw error;
      }
    },

    async isClaimed(storyId) {
      const claims = await getDatabase()
        .select({ storyId: summaryClaims.storyId })
        .from(summaryClaims)
        .where(
          and(
            eq(summaryClaims.storyId, storyId),
            gt(summaryClaims.expiresAt, sql`now()`),
          ),
        );
      return claims.length > 0;
    },

    releaseClaim,

    async saveSummary(summary, token) {
      const database = getDatabase();
      const written = await database
        .insert(summaries)
        .select(
          // Selects one row if the claim is still held, otherwise none. The lock
          // keeps another request from taking the claim over during the save.
          database
            .select(toSelection(summary))
            .from(summaryClaims)
            .where(heldWith(summary.storyId, token))
            .for("update"),
        )
        .onConflictDoUpdate({
          target: summaries.storyId,
          set: replacementColumns,
        })
        .returning({ storyId: summaries.storyId });
      return written.length > 0;
    },
  };
}

let database: PgDatabase<PgQueryResultHKT> | undefined;

// Connects on the first query rather than on import, so that mock mode and the
// build need no database.
function getNeonDatabase() {
  if (!database) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error(
        "DATABASE_URL is not set. It is required to read and save summaries.",
      );
    }
    database = drizzle(neon(url));
  }
  return database;
}

export const summaryStore = createSummaryStore(getNeonDatabase);

export const getSummaryStore = (): SummaryStore =>
  process.env.ENVIRONMENT === "development" ? mockStore : summaryStore;
