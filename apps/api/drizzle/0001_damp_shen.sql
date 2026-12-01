CREATE TABLE "study_assignments" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"study_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"arm" text NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"pre_test_at" timestamp with time zone,
	"post_test_at" timestamp with time zone,
	"delayed_due_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "study_assignments_study_id_unique" UNIQUE("study_id"),
	CONSTRAINT "study_assignments_arm_check" CHECK ("study_assignments"."arm" in ('text', 'passive', 'predict_bughunt'))
);
--> statement-breakpoint
CREATE TABLE "study_consents" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"version" text NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "study_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"study_id" uuid NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "study_assignments" ADD CONSTRAINT "study_assignments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_consents" ADD CONSTRAINT "study_consents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_events" ADD CONSTRAINT "study_events_study_id_study_assignments_study_id_fk" FOREIGN KEY ("study_id") REFERENCES "public"."study_assignments"("study_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "study_events_study_created_idx" ON "study_events" USING btree ("study_id","created_at");