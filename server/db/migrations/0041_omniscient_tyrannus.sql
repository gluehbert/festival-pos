CREATE TABLE "guest_feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"guest_session_id" uuid NOT NULL,
	"table_no" integer NOT NULL,
	"rating" smallint NOT NULL,
	"comment" text,
	"is_trial" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guest_feedback_rating_chk" CHECK ("guest_feedback"."rating" BETWEEN 1 AND 3),
	CONSTRAINT "guest_feedback_comment_chk" CHECK (char_length("guest_feedback"."comment") <= 300)
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "guest_feedback_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "guest_feedback" ADD CONSTRAINT "guest_feedback_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "guest_feedback_session_uq" ON "guest_feedback" USING btree ("guest_session_id");