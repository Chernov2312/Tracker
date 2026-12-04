DROP INDEX "exams_user_id_index";--> statement-breakpoint
CREATE INDEX "exams_user_id_created_at_id_index" ON "exams" USING btree ("user_id","created_at","id");