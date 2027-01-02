import {
  bigint,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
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
  // Hacker News's own total for the story when the summary was made, which an
  // outdated summary is judged by. Null for every summary saved before this was
  // recorded.
  storyCommentCount: integer("story_comment_count"),
  // What writing the summary used and cost. Null where unknown, as for every
  // summary saved before these were recorded.
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  // The part of the output tokens spent on reasoning.
  reasoningTokens: integer("reasoning_tokens"),
  costUsd: numeric("cost_usd"),
});

/**
 * One row for each story whose summary is being generated, so that only one
 * request generates it. A row outlives its request only after a crash, and then
 * counts for nothing once it expires.
 */
export const summaryClaims = pgTable("summary_claims", {
  storyId: bigint("story_id", { mode: "number" }).primaryKey(),
  // Known only to the request that made the claim.
  token: uuid("token").notNull(),
  // By the database's clock, as those of the app's instances can differ.
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
