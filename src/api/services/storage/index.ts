import { neon } from "@neondatabase/serverless";
import { eq, getTableColumns, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { CommentSummary, commentSummarySchema } from "../summary/schema";
import { summaries } from "./schema";

export type NewSummary = {
  storyId: number;
  content: CommentSummary;
  model: string;
  commentCount: number;
  inputTokens: number | null;
  outputTokens: number | null;
  reasoningTokens: number | null;
  costUsd: string | null;
};

export type SummaryStore = {
  /** Resolves to nothing for a summary that isn't in the current format. */
  getSummary: (storyId: number) => Promise<CommentSummary | undefined>;
  /**
   * Replaces a summary that isn't in the current format. Does nothing if the
   * story already has one that is, whichever model wrote it.
   */
  saveSummary: (summary: NewSummary) => Promise<void>;
};

export function createSummaryStore(
  getDatabase: () => PgDatabase<PgQueryResultHKT>,
): SummaryStore {
  const findRow = async (storyId: number) => {
    const [row] = await getDatabase()
      .select({ content: summaries.content })
      .from(summaries)
      .where(eq(summaries.storyId, storyId));
    return row;
  };
  // The one test of the format, for both reading and replacing.
  const read = (content: unknown) =>
    commentSummarySchema.safeParse(content).data;

  return {
    async getSummary(storyId) {
      const row = await findRow(storyId);
      return row && read(row.content);
    },

    async saveSummary(summary) {
      try {
        const existing = await findRow(summary.storyId);
        if (existing && read(existing.content)) return;

        const insert = getDatabase().insert(summaries).values(summary);
        const written = await (
          existing
            ? insert.onConflictDoUpdate({
                target: summaries.storyId,
                set: REPLACEMENT,
                // Only over the content just rejected, so that a summary saved
                // in the meantime is never overwritten.
                setWhere: sql`${summaries.content} = ${JSON.stringify(existing.content)}::jsonb`,
              })
            : insert.onConflictDoNothing({ target: summaries.storyId })
        ).returning({ storyId: summaries.storyId });

        if (written.length > 0) {
          console.log("Summary created", summary.storyId);
        }
      } catch (error) {
        console.error("Error creating summary:", error);
        throw error;
      }
    },
  };
}

/** Every column but the key, taken from the row that couldn't be inserted. */
const REPLACEMENT = Object.fromEntries(
  Object.entries(getTableColumns(summaries))
    .filter(([key]) => key !== "storyId")
    .map(([key, column]) => [key, sql.raw(`excluded."${column.name}"`)]),
);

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
