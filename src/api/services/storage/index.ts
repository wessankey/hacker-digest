import { neon } from "@neondatabase/serverless";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type { CommentSummary } from "../summary/schema";
import { summaries } from "./schema";

export type NewSummary = {
  storyId: number;
  content: CommentSummary;
  model: string;
  commentCount: number;
};

export type SummaryStore = {
  getSummary: (storyId: number) => Promise<CommentSummary | undefined>;
  /** Does nothing if the story already has a summary. */
  saveSummary: (summary: NewSummary) => Promise<void>;
};

export function createSummaryStore(
  getDatabase: () => PgDatabase<PgQueryResultHKT>,
): SummaryStore {
  return {
    async getSummary(storyId) {
      const [row] = await getDatabase()
        .select({ content: summaries.content })
        .from(summaries)
        .where(eq(summaries.storyId, storyId));
      return row?.content;
    },

    async saveSummary(summary) {
      try {
        const created = await getDatabase()
          .insert(summaries)
          .values(summary)
          .onConflictDoNothing({ target: summaries.storyId })
          .returning({ storyId: summaries.storyId });

        if (created.length > 0) {
          console.log("Summary created", summary.storyId);
        }
      } catch (error) {
        console.error("Error creating summary:", error);
        throw error;
      }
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
