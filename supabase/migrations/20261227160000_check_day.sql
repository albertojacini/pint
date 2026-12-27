-- The day Pint last looked at a record, set by the Enrichment store when a
-- Pass is approved, not through an Edit: evidence that Pint looked, no claim
-- about the world (docs/adr/0001). Null until a Pass has checked it.
-- Field meaning: app/src/lib/db/schema/government.ts. Issue #96.
ALTER TABLE public."gov_provisions" ADD COLUMN "checked_on" date;
ALTER TABLE public."gov_initiatives" ADD COLUMN "checked_on" date;
