CREATE TABLE "gov_initiative_provisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"initiative_id" uuid NOT NULL,
	"provision_id" uuid NOT NULL,
	"effect" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gov_initiatives" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_id" uuid NOT NULL,
	"administration_id" uuid,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"tagline" text,
	"description" text,
	"avatar_url" text,
	"status" text DEFAULT 'planned' NOT NULL,
	"relevance" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gov_provisions" ADD COLUMN "starts_on" date;--> statement-breakpoint
ALTER TABLE "gov_provisions" ADD COLUMN "ends_on" date;--> statement-breakpoint
ALTER TABLE "gov_initiative_provisions" ADD CONSTRAINT "gov_initiative_provisions_initiative_id_gov_initiatives_id_fk" FOREIGN KEY ("initiative_id") REFERENCES "public"."gov_initiatives"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_initiative_provisions" ADD CONSTRAINT "gov_initiative_provisions_provision_id_gov_provisions_id_fk" FOREIGN KEY ("provision_id") REFERENCES "public"."gov_provisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_initiatives" ADD CONSTRAINT "gov_initiatives_entity_id_gov_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."gov_entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gov_initiatives" ADD CONSTRAINT "gov_initiatives_administration_id_gov_administrations_id_fk" FOREIGN KEY ("administration_id") REFERENCES "public"."gov_administrations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "gov_initiative_provisions_unique" ON "gov_initiative_provisions" USING btree ("initiative_id","provision_id");--> statement-breakpoint
CREATE INDEX "idx_gov_initiative_provisions_provision_id" ON "gov_initiative_provisions" USING btree ("provision_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gov_initiatives_entity_slug_unique" ON "gov_initiatives" USING btree ("entity_id","slug");--> statement-breakpoint
CREATE INDEX "idx_gov_initiatives_administration_id" ON "gov_initiatives" USING btree ("administration_id");