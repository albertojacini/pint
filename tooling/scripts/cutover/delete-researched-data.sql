-- ============================================================================
-- ONE-OFF: delete every researched record from a database (issue #45, spec #33)
--
-- The Inventory starts from nothing: every Provision and Initiative goes, with
-- what hangs off them, every Document, and every row of the old pipeline
-- (gov_pipeline_*) and of the Inventory (inventory_*, research_edits).
-- Run once on prod, by a human, then never again.
--
-- ORDER OF THE CUTOVER
--   1. Dump prod:                   pnpm db:dump
--      Check the dump holds the rows about to go, e.g.
--        grep -c . backups/<new>/data.sql
--        grep -n 'COPY "public"."gov_provisions"' backups/<new>/data.sql
--   2. Run this script in ROLLBACK mode (the default) and read the counts.
--   3. Run it again in COMMIT mode.
--   4. Merge the cutover branch: its migration drops the gov_pipeline_* tables.
--      (This script names those tables, so it only runs before that migration.)
--
-- HOW TO RUN (from the repo root; PROD_URL is DATABASE_CONNECTION_POOLER_URL
-- from .env.prod)
--   Dry run, ends with ROLLBACK, changes nothing:
--     psql "$PROD_URL" -f tooling/scripts/cutover/delete-researched-data.sql
--   For real, ends with COMMIT:
--     psql "$PROD_URL" -v commit=1 -f tooling/scripts/cutover/delete-researched-data.sql
--   Without psql on this machine, the local Supabase container has one:
--     docker exec -i supabase_db_provisions-to-prod psql "$PROD_URL" [-v commit=1] \
--       < tooling/scripts/cutover/delete-researched-data.sql
--
-- Everything runs in one transaction. It stops at the first error
-- (ON_ERROR_STOP) and nothing is written. Before deleting, it checks the
-- catalog: a table referencing Provisions, Initiatives or Documents that this
-- script does not know about aborts it. After deleting, it raises (and so
-- rolls back) unless the deleted tables are empty, the partly deleted tables
-- no longer point at a deleted record, and every other table has the same
-- count as before.
--
-- DELETED ENTIRELY
--   gov_provisions, gov_initiatives, and their links: gov_record_documents,
--   gov_initiative_provisions, gov_provision_type_assocs, gov_provision_artifacts
--   sou_documents, kno_artifact_sources (every Artifact source is a Document)
--   gov_pipeline_runs, gov_pipeline_candidates, gov_pipeline_mentions, gov_pipeline_edits
--   inventory_sweeps, inventory_checklist_entries, inventory_checklist_entry_documents,
--   inventory_mentions, inventory_candidates, inventory_candidate_mentions,
--   inventory_sweep_log, research_edits
--
-- DELETED IN PART (rows about a Provision or an Initiative; no FK, by type)
--   gov_changes          Changes whose target is a Provision or an Initiative
--   tax_taggables        Tags on a Provision or an Initiative
--   kno_artifacts        Artifacts linked to a Provision (an Artifact is a
--                        dataset about one Provision)
--   disc_posts           Posts about a Provision                          (*)
--   disc_comments,       the comments, proposal votes and votes on those
--   disc_proposal_votes, Posts                                            (*)
--   disc_votes
--
--   (*) NOT NAMED IN THE ISSUE: users' discussions of a Provision go with it.
--       They point at the Provision by id with no FK, and the new Provisions
--       will have new ids, so they could not be reattached anyway. If they
--       matter, they are in the dump.
--
-- KEPT, AND CHECKED UNCHANGED (every other table, including)
--   gov_entities, gov_entity_relations, gov_administrations, gov_members,
--   gov_people, tax_categories, tax_tags, sou_publishers (with the own-site
--   hosts), gov_provision_types, eve_events, pol_*, gamvot_*, acc_*, auth.users
--
--   Two things change in kept tables without changing their counts:
--   - gov_changes about an Entity or Administration that name an Initiative
--     lose that link (initiative_id is set to null by its FK).
--   - Events cited only by the deleted Changes stay, cited by nothing.
--   Both are counted in the output below.
--
-- Not touched: Supabase storage (Provision icons), which this cannot reach.
-- ============================================================================

\set ON_ERROR_STOP on
\if :{?commit}
\else
  \set commit 0
\endif

BEGIN;

-- ---------------------------------------------------------------------------
-- What this script knows. Anything else referencing the deleted records aborts.
-- ---------------------------------------------------------------------------

CREATE TEMP TABLE cutover_plan (tbl text PRIMARY KEY, fate text NOT NULL) ON COMMIT DROP;
INSERT INTO cutover_plan VALUES
  ('gov_provisions', 'deleted'), ('gov_initiatives', 'deleted'),
  ('gov_record_documents', 'deleted'), ('gov_initiative_provisions', 'deleted'),
  ('gov_provision_type_assocs', 'deleted'), ('gov_provision_artifacts', 'deleted'),
  ('sou_documents', 'deleted'), ('kno_artifact_sources', 'deleted'),
  ('gov_pipeline_runs', 'deleted'), ('gov_pipeline_candidates', 'deleted'),
  ('gov_pipeline_mentions', 'deleted'), ('gov_pipeline_edits', 'deleted'),
  ('inventory_sweeps', 'deleted'), ('inventory_checklist_entries', 'deleted'),
  ('inventory_checklist_entry_documents', 'deleted'), ('inventory_mentions', 'deleted'),
  ('inventory_candidates', 'deleted'), ('inventory_candidate_mentions', 'deleted'),
  ('inventory_sweep_log', 'deleted'), ('research_edits', 'deleted'),
  ('gov_changes', 'in part'), ('tax_taggables', 'in part'), ('kno_artifacts', 'in part'),
  ('disc_posts', 'in part'), ('disc_comments', 'in part'),
  ('disc_proposal_votes', 'in part'), ('disc_votes', 'in part');

DO $$
DECLARE
  unknown text;
BEGIN
  -- Tables with a foreign key to a table being emptied.
  SELECT string_agg(DISTINCT c.conrelid::regclass::text, ', ') INTO unknown
  FROM pg_constraint c
  WHERE c.contype = 'f'
    AND c.confrelid::regclass::text IN (SELECT tbl FROM cutover_plan WHERE fate = 'deleted')
    AND c.conrelid::regclass::text NOT IN (SELECT tbl FROM cutover_plan);
  IF unknown IS NOT NULL THEN
    RAISE EXCEPTION 'Tables referencing deleted records that this script does not handle: %', unknown;
  END IF;

  -- Tables pointing at records by type and id, with no foreign key.
  SELECT string_agg(DISTINCT table_name, ', ') INTO unknown
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND column_name IN ('target_type', 'taggable_type', 'target_table', 'record_type')
    AND table_name NOT IN (SELECT tbl FROM cutover_plan);
  IF unknown IS NOT NULL THEN
    RAISE EXCEPTION 'Tables pointing at records by type that this script does not handle: %', unknown;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Counts before
-- ---------------------------------------------------------------------------

CREATE TEMP TABLE cutover_counts (tbl text PRIMARY KEY, before bigint, expected bigint, after bigint) ON COMMIT DROP;

DO $$
DECLARE
  t text;
  n bigint;
BEGIN
  FOR t IN
    SELECT quote_ident(table_name) FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    UNION ALL SELECT 'auth.users'
  LOOP
    EXECUTE format('SELECT count(*) FROM %s', t) INTO n;
    INSERT INTO cutover_counts (tbl, before) VALUES (t, n);
  END LOOP;
END $$;

-- Side effects on kept tables, counted before they happen.
SELECT
  (SELECT count(*) FROM gov_changes
    WHERE target_type NOT IN ('provision', 'initiative') AND initiative_id IS NOT NULL)
    AS kept_changes_losing_their_initiative,
  (SELECT count(*) FROM eve_events e
    WHERE EXISTS (SELECT 1 FROM gov_changes c WHERE c.event_id = e.id AND c.target_type IN ('provision', 'initiative'))
      AND NOT EXISTS (SELECT 1 FROM gov_changes c WHERE c.event_id = e.id AND c.target_type NOT IN ('provision', 'initiative')))
    AS events_left_cited_by_nothing;

-- The Artifacts to delete, remembered before their links go.
CREATE TEMP TABLE cutover_artifacts ON COMMIT DROP AS
  SELECT DISTINCT artifact_id AS id FROM gov_provision_artifacts;

-- What each table must hold afterwards: kept ones as before, emptied ones
-- nothing, partly deleted ones the rows not about a Provision or Initiative.
CREATE TEMP TABLE cutover_kept_posts ON COMMIT DROP AS
  SELECT id FROM disc_posts WHERE target_type <> 'provision';
UPDATE cutover_counts SET expected = before;
UPDATE cutover_counts SET expected = 0
  WHERE tbl IN (SELECT tbl FROM cutover_plan WHERE fate = 'deleted');
UPDATE cutover_counts SET expected = CASE tbl
  WHEN 'gov_changes' THEN (SELECT count(*) FROM gov_changes WHERE target_type NOT IN ('provision', 'initiative'))
  WHEN 'tax_taggables' THEN (SELECT count(*) FROM tax_taggables WHERE taggable_type NOT IN ('provision', 'initiative'))
  WHEN 'kno_artifacts' THEN (SELECT count(*) FROM kno_artifacts WHERE id NOT IN (SELECT id FROM cutover_artifacts))
  WHEN 'disc_posts' THEN (SELECT count(*) FROM cutover_kept_posts)
  WHEN 'disc_comments' THEN (SELECT count(*) FROM disc_comments WHERE post_id IN (SELECT id FROM cutover_kept_posts))
  WHEN 'disc_proposal_votes' THEN (SELECT count(*) FROM disc_proposal_votes WHERE post_id IN (SELECT id FROM cutover_kept_posts))
  WHEN 'disc_votes' THEN (SELECT count(*) FROM disc_votes v WHERE
      (v.target_type = 'post' AND v.target_id IN (SELECT id FROM cutover_kept_posts))
   OR (v.target_type = 'comment' AND v.target_id IN (SELECT id FROM disc_comments WHERE post_id IN (SELECT id FROM cutover_kept_posts)))
   OR v.target_type NOT IN ('post', 'comment'))
  END
  WHERE tbl IN (SELECT tbl FROM cutover_plan WHERE fate = 'in part');

-- ---------------------------------------------------------------------------
-- Deletes, children before parents
-- ---------------------------------------------------------------------------

-- Discussions of Provisions (disc_posts.target_type allows no Initiative).
DELETE FROM disc_votes v
WHERE (v.target_type = 'post' AND v.target_id IN (SELECT id FROM disc_posts WHERE target_type = 'provision'))
   OR (v.target_type = 'comment' AND v.target_id IN (
        SELECT dc.id FROM disc_comments dc JOIN disc_posts p ON p.id = dc.post_id WHERE p.target_type = 'provision'));
DELETE FROM disc_proposal_votes WHERE post_id IN (SELECT id FROM disc_posts WHERE target_type = 'provision');
DELETE FROM disc_comments WHERE post_id IN (SELECT id FROM disc_posts WHERE target_type = 'provision');
DELETE FROM disc_posts WHERE target_type = 'provision';

-- Tags and Changes of Provisions and Initiatives.
DELETE FROM tax_taggables WHERE taggable_type IN ('provision', 'initiative');
DELETE FROM gov_changes WHERE target_type IN ('provision', 'initiative');

-- The Inventory and its Edits.
DELETE FROM research_edits;
DELETE FROM inventory_candidate_mentions;
DELETE FROM inventory_checklist_entry_documents;
DELETE FROM inventory_sweep_log;
DELETE FROM inventory_mentions;
DELETE FROM inventory_candidates;
DELETE FROM inventory_checklist_entries;
DELETE FROM inventory_sweeps;

-- The old pipeline.
DELETE FROM gov_pipeline_edits;
DELETE FROM gov_pipeline_mentions;
DELETE FROM gov_pipeline_candidates;
DELETE FROM gov_pipeline_runs;

-- Links of Provisions and Initiatives, then the records.
DELETE FROM gov_record_documents;
DELETE FROM gov_initiative_provisions;
DELETE FROM gov_provision_type_assocs;
DELETE FROM gov_provision_artifacts;
DELETE FROM kno_artifact_sources WHERE artifact_id IN (SELECT id FROM cutover_artifacts);
DELETE FROM kno_artifacts WHERE id IN (SELECT id FROM cutover_artifacts);
DELETE FROM gov_initiatives;
DELETE FROM gov_provisions;

-- Documents.
DELETE FROM kno_artifact_sources;
DELETE FROM sou_documents;

-- ---------------------------------------------------------------------------
-- Counts after, and the checks
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  t text;
  n bigint;
BEGIN
  FOR t IN SELECT tbl FROM cutover_counts LOOP
    EXECUTE format('SELECT count(*) FROM %s', t) INTO n;
    UPDATE cutover_counts SET after = n WHERE tbl = t;
  END LOOP;
END $$;

SELECT c.tbl AS "table", coalesce(p.fate, 'kept') AS fate, c.before, c.after, c.before - c.after AS deleted
FROM cutover_counts c LEFT JOIN cutover_plan p ON p.tbl = c.tbl
ORDER BY coalesce(p.fate, 'kept') DESC, c.tbl;

DO $$
DECLARE
  bad text;
BEGIN
  SELECT string_agg(format('%s (%s): %s rows, expected %s', c.tbl, coalesce(p.fate, 'kept'), c.after, c.expected), '; ') INTO bad
  FROM cutover_counts c LEFT JOIN cutover_plan p ON p.tbl = c.tbl
  WHERE c.after <> c.expected;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'Counts not as expected: %', bad;
  END IF;

  IF EXISTS (SELECT 1 FROM gov_changes WHERE target_type IN ('provision', 'initiative') OR initiative_id IS NOT NULL)
     OR EXISTS (SELECT 1 FROM tax_taggables WHERE taggable_type IN ('provision', 'initiative'))
     OR EXISTS (SELECT 1 FROM disc_posts WHERE target_type = 'provision') THEN
    RAISE EXCEPTION 'Rows about a deleted Provision or Initiative remain';
  END IF;
END $$;

\if :commit
  COMMIT;
  \echo 'COMMITTED: the researched data is deleted.'
\else
  ROLLBACK;
  \echo 'ROLLED BACK (dry run): nothing changed. Run with -v commit=1 to delete.'
\endif
