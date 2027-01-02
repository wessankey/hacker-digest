CREATE TABLE "daily_spend" (
	"day" date PRIMARY KEY NOT NULL,
	"spent_usd" numeric NOT NULL
);
--> statement-breakpoint
CREATE TABLE "daily_visitor_summaries" (
	"day" date NOT NULL,
	"visitor_id" text NOT NULL,
	"summary_count" integer NOT NULL,
	CONSTRAINT "daily_visitor_summaries_day_visitor_id_pk" PRIMARY KEY("day","visitor_id")
);
