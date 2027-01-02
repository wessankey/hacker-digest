CREATE TABLE "summary_claims" (
	"story_id" bigint PRIMARY KEY NOT NULL,
	"token" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "summaries" ADD COLUMN "story_comment_count" integer;