ALTER TABLE "exams" ADD COLUMN "share_token" text;--> statement-breakpoint
ALTER TABLE "exams" ADD CONSTRAINT "exams_share_token_unique" UNIQUE("share_token");