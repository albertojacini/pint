ALTER TABLE "tax_categories" ADD COLUMN "key" text NOT NULL;--> statement-breakpoint
ALTER TABLE "tax_categories" ADD CONSTRAINT "tax_categories_key_unique" UNIQUE("key");