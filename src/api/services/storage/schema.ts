import {
  bigint,
  integer,
  jsonb,
  numeric,
  pgTable,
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
