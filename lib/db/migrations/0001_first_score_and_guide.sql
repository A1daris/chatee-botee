ALTER TABLE "messages" ADD COLUMN "question" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "guide" jsonb;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "first_correctness" smallint;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "first_clarity" smallint;