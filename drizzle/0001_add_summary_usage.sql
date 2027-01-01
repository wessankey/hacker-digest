ALTER TABLE "summaries" ADD COLUMN "input_tokens" integer;--> statement-breakpoint
ALTER TABLE "summaries" ADD COLUMN "output_tokens" integer;--> statement-breakpoint
ALTER TABLE "summaries" ADD COLUMN "reasoning_tokens" integer;--> statement-breakpoint
ALTER TABLE "summaries" ADD COLUMN "cost_usd" numeric;