-- The Category tree is kept in git
-- (tooling/scripts/gov-pipeline/categories-tree.mjs) and written to the
-- database by `gov-pipeline categories sync`.
-- Field meanings: app/src/lib/db/schema/taxonomy.ts.

-- A Category gets a key: its identity in the tree file. The sync matches rows
-- to the file by it, so a Category can be renamed or moved and keep what
-- points at it.
ALTER TABLE public."tax_categories" ADD COLUMN "key" text;

-- Existing rows: the title as a slug (titles are unique today).
UPDATE public."tax_categories"
SET "key" = trim(both '-' from lower(regexp_replace("title", '[^a-zA-Z0-9]+', '-', 'g')));

-- The one kept row whose title changes: give it the key the file uses.
UPDATE public."tax_categories" SET "key" = 'public-transport' WHERE "key" = 'public-transportation';

ALTER TABLE public."tax_categories" ALTER COLUMN "key" SET NOT NULL;
ALTER TABLE public."tax_categories" ADD CONSTRAINT "tax_categories_key_unique" UNIQUE ("key");

-- A Category says what a thing does, never which level of government does it:
-- no Category is limited to some Entity types any more.
ALTER TABLE public."tax_categories" DROP COLUMN "only_entities_with_types";
