ALTER TABLE "gov_changes" ADD COLUMN "initiative_id" uuid;--> statement-breakpoint
ALTER TABLE "gov_initiatives" ADD COLUMN "started_on" date;--> statement-breakpoint
ALTER TABLE "gov_initiatives" ADD COLUMN "target_on" date;--> statement-breakpoint
ALTER TABLE "gov_initiatives" ADD COLUMN "ended_on" date;--> statement-breakpoint
ALTER TABLE "gov_initiatives" ADD COLUMN "planned_cost" bigint;--> statement-breakpoint
ALTER TABLE "gov_initiatives" ADD COLUMN "actual_cost" bigint;--> statement-breakpoint
ALTER TABLE "gov_initiatives" ADD COLUMN "currency" text;--> statement-breakpoint
ALTER TABLE "gov_changes" ADD CONSTRAINT "gov_changes_initiative_id_gov_initiatives_id_fk" FOREIGN KEY ("initiative_id") REFERENCES "public"."gov_initiatives"("id") ON DELETE set null ON UPDATE no action;