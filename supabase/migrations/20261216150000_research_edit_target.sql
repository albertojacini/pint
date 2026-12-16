-- A new Edit operation, `target`: adds, changes the effect of, or removes one
-- Initiative-Provision row (gov_initiative_provisions), so each target of an
-- Initiative is approved or rejected on its own. Issue #57.
ALTER TABLE public.research_edits DROP CONSTRAINT research_edits_operation_check;
ALTER TABLE public.research_edits ADD CONSTRAINT research_edits_operation_check
  CHECK ("operation" IN ('create', 'update', 'merge', 'status', 'remove', 'target'));
