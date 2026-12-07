-- Provisions are what an entity has on a date; initiatives are what an
-- administration does over a period (see GLOSSARY.md and issue #9).
-- Column semantics: app/src/lib/db/schema/government.ts.

-- Provision lifecycle: planned | active | suspended | ended.
-- 'repealed' was one way of ending; it becomes 'ended'.
UPDATE public.gov_provisions SET status = 'ended' WHERE status = 'repealed';
ALTER TABLE public.gov_provisions ADD CONSTRAINT gov_provisions_status_check
  CHECK (status IN ('planned', 'active', 'suspended', 'ended'));

-- Initiative timeline and budget, needed to judge "on time" and "on budget".
ALTER TABLE public.gov_initiatives
  ADD COLUMN started_on date,
  ADD COLUMN target_on date,
  ADD COLUMN ended_on date,
  ADD COLUMN planned_cost bigint,
  ADD COLUMN actual_cost bigint,
  ADD COLUMN currency text;

-- An initiative can also end a provision (a repeal, a sale).
ALTER TABLE public.gov_initiative_provisions DROP CONSTRAINT gov_initiative_provisions_effect_check;
ALTER TABLE public.gov_initiative_provisions ADD CONSTRAINT gov_initiative_provisions_effect_check
  CHECK (effect IN ('creates', 'changes', 'ends'));

-- A change can name the initiative that produced it.
ALTER TABLE public.gov_changes
  ADD COLUMN initiative_id uuid REFERENCES public.gov_initiatives(id) ON DELETE SET NULL;
CREATE INDEX idx_gov_changes_initiative_id ON public.gov_changes (initiative_id);

-- Hosted happenings (Olympics, Expo, conferences) get their own provision type.
INSERT INTO public.gov_provision_types (code, label, description) VALUES
  ('hosting', 'Hosting', 'Hosted happenings: games, exhibitions, summits, conferences');
