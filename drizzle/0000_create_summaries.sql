CREATE TABLE "summaries" (
	"story_id" bigint PRIMARY KEY NOT NULL,
	"content" jsonb NOT NULL,
	"model" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"comment_count" integer NOT NULL
);
