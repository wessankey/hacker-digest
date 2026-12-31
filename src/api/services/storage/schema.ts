import {
  bigint,
  integer,
  jsonb,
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
});
