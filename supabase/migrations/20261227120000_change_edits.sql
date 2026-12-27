-- A `change` Edit adds, corrects or removes one Change of a record
-- (gov_changes). Field meaning: app/src/lib/db/schema/research.ts. Issue #90.
ALTER TABLE public."research_edits" DROP CONSTRAINT "research_edits_operation_check";
ALTER TABLE public."research_edits" ADD CONSTRAINT "research_edits_operation_check"
  CHECK ("operation" IN ('create', 'update', 'merge', 'status', 'remove', 'target', 'figure', 'change'));
