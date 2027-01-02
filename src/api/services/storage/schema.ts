import {
  bigint,
  date,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type { CommentSummary } from "../summary/schema";

// After changing this file, run `bun run db:generate` and commit the result.
export const summaries = pgTable("summaries", {
  storyId: bigint("story_id", { mode: "number" }).primaryKey(),
  content: jsonb("content").$type<CommentSummary>().notNull(),
  model: text("model").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  // The number of comments sent to the model.
  commentCount: integer("comment_count").notNull(),
  // What writing the summary used and cost. Null where unknown, as for every
  // summary saved before these were recorded.
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  // The part of the output tokens spent on reasoning.
  reasoningTokens: integer("reasoning_tokens"),
  costUsd: numeric("cost_usd"),
});

// A day in the tables below is a UTC calendar day.

/** What the whole site has spent on AI calls each day. */
export const dailySpend = pgTable("daily_spend", {
  day: date("day").primaryKey(),
  // Includes an amount reserved for each call in progress, and for each call
  // whose actual cost never became known.
  spentUsd: numeric("spent_usd").notNull(),
});

/** How many new summaries each visitor has asked for each day. */
export const dailyVisitorSummaries = pgTable(
  "daily_visitor_summaries",
  {
    day: date("day").notNull(),
    // A keyed hash that changes daily, never an IP address. See visitorId.ts.
    visitorId: text("visitor_id").notNull(),
    summaryCount: integer("summary_count").notNull(),
  },
  (table) => [primaryKey({ columns: [table.day, table.visitorId] })],
);
