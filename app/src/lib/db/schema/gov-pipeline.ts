import {
  pgTable,
  text,
  uuid,
  timestamp,
  date,
  real,
  bigint,
  jsonb,
  uniqueIndex,
  index,
  check,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { entities, provisions, initiatives } from './government'

// ============================================================================
// GOV PIPELINE SUBSYSTEM (gov_pipeline_)
//
// Working memory and provenance of the research that fills the product tables.
// Meaning of Run, Candidate, Mention, Verdict and Edit: GLOSSARY.md, "Pipeline".
// Why it exists: docs/adr/0001-prod-is-the-source-of-truth.md.
//
// The app never reads or writes these tables: RLS is on with no policy, so
// only the database owner (the scripts in tooling/scripts/gov-pipeline/) gets
// in. Those scripts are the only code that writes researched data to product
// tables, and they do it by applying Edits.
// ============================================================================

export const GOV_PIPELINE_RUN_REQUESTS = ['sweep', 'vet', 'review', 'enrich', 'migration'] as const
export const GOV_PIPELINE_CANDIDATE_KINDS = ['provision', 'initiative'] as const
export const GOV_PIPELINE_VERDICTS = [
  'new',
  'same-as-existing',
  'not-a-provision',
  'not-an-initiative',
  'other-entity',
  'unresolved',
] as const
export const GOV_PIPELINE_EDIT_OPERATIONS = ['create', 'update', 'merge', 'status'] as const
export const GOV_PIPELINE_EDIT_STATES = ['pending', 'approved', 'applied', 'rejected'] as const

// One session's or one agent's piece of work. Everything found or proposed
// during it points back here, so "where does this come from?" has an answer.
export const govPipelineRuns = pgTable(
  'gov_pipeline_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // What was asked. sweep: find everything an Entity has, or everything in
    // one policy area; vet: judge one named thing; review: re-judge existing
    // Candidates; enrich: describe accepted Provisions or Initiatives (dates,
    // Category, description, costs...); migration: data carried over from somewhere else, as is.
    request: text('request', { enum: GOV_PIPELINE_RUN_REQUESTS }).notNull(),
    entityId: uuid('entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    // The rest of the request in free text: the policy area swept, the thing
    // vetted, the file migrated.
    scope: text('scope'),
    // Who ran it: a person's name, or the name of the skill or agent.
    runBy: text('run_by').notNull(),
    // When the Run started. A Run has no end: it is a label, not a job.
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_gov_pipeline_runs_entity_id').on(table.entityId),
    check(
      'gov_pipeline_runs_request_check',
      sql`${table.request} IN ('sweep', 'vet', 'review', 'enrich', 'migration')`
    ),
  ]
).enableRLS()

// The Mentions judged to be one thing, with the Verdict on it. The only
// pipeline record with a state. Never deleted: a rejected Candidate stays so a
// later sweep matches against it and stays silent.
export const govPipelineCandidates = pgTable(
  'gov_pipeline_candidates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entityId: uuid('entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    // What it would be if accepted: a row of gov_provisions or of
    // gov_initiatives.
    kind: text('kind', { enum: GOV_PIPELINE_CANDIDATE_KINDS }).notNull(),
    // Short stable handle, unique per Entity and kind, fixed once set: the
    // scripts find a Candidate by it and never change it. Becomes the slug of
    // the Provision or Initiative created from the Candidate.
    key: text('key').notNull(),
    // Follows the rules on gov_provisions.title or gov_initiatives.title.
    title: text('title').notNull(),
    // Everything else it answers to: aliases, brand names, and the names of
    // small things that are data about it ("ZTL Isola" on "Zone a traffico
    // limitato"). Matching a new Mention depends on them.
    names: text('names')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    // new: accepted, a thing not yet in the product table; same-as-existing:
    // accepted, the product row was already there; not-a-provision: rejected
    // as a Provision (a plan, a campaign, a dataset, a private thing);
    // not-an-initiative: rejected as an Initiative (a planned Change, an effort
    // with no end state, a plan, a campaign, a study); other-entity: rejected,
    // governed or undertaken by another Entity; unresolved: waiting for a fact
    // or a decision. Each of the two "not" Verdicts goes with its own kind.
    verdict: text('verdict', { enum: GOV_PIPELINE_VERDICTS }).notNull(),
    // One line saying why the verdict.
    reason: text('reason'),
    // tagline, status: identity of an accepted Candidate, copied into the
    // create Edit. Same meaning and values as on gov_provisions or
    // gov_initiatives, by kind.
    tagline: text('tagline'),
    status: text('status'),
    // Provisions only (an Initiative has no parent). The key of the Candidate
    // it sits under: same Entity, same kind, itself
    // accepted. A key and not an id, so parent and child can be recorded in
    // any order. When either is created as a Provision, applying the Edit sets
    // gov_provisions.parent_id from it.
    parentKey: text('parent_key'),
    // Identifiers in outside registries, by scheme: { "wikidata": "Q3832826" }.
    externalIds: jsonb('external_ids').$type<Record<string, string>>().notNull().default({}),
    // Anything that helps decide the verdict and fits nowhere else.
    notes: text('notes'),
    // The product row, once there is one: provision_id on a Candidate of kind
    // provision, initiative_id on one of kind initiative. Set when a create
    // Edit for this Candidate is applied, or by hand for same-as-existing.
    provisionId: uuid('provision_id').references(() => provisions.id, { onDelete: 'set null' }),
    initiativeId: uuid('initiative_id').references(() => initiatives.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('gov_pipeline_candidates_entity_kind_key_unique').on(
      table.entityId,
      table.kind,
      table.key
    ),
    index('idx_gov_pipeline_candidates_provision_id').on(table.provisionId),
    index('idx_gov_pipeline_candidates_initiative_id').on(table.initiativeId),
    check('gov_pipeline_candidates_kind_check', sql`${table.kind} IN ('provision', 'initiative')`),
    check(
      'gov_pipeline_candidates_verdict_check',
      sql`${table.verdict} IN ('new', 'same-as-existing', 'not-a-provision', 'not-an-initiative', 'other-entity', 'unresolved')`
    ),
  ]
).enableRLS()

// One source naming something. Append-only, no state: the same wording at the
// same URL for the same Candidate is stored once. Whole page text is never
// stored.
export const govPipelineMentions = pgTable(
  'gov_pipeline_mentions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    candidateId: uuid('candidate_id')
      .notNull()
      .references(() => govPipelineCandidates.id, { onDelete: 'cascade' }),
    // The exact words the source uses for the thing.
    wording: text('wording').notNull(),
    url: text('url').notNull(),
    // The day the source was read.
    seenOn: date('seen_on').notNull(),
    // At most one sentence around the wording, when it helps decide the verdict.
    context: text('context'),
    // The Run that found it.
    runId: uuid('run_id')
      .notNull()
      .references(() => govPipelineRuns.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('gov_pipeline_mentions_candidate_url_wording_unique').on(
      table.candidateId,
      table.url,
      table.wording
    ),
    index('idx_gov_pipeline_mentions_run_id').on(table.runId),
  ]
).enableRLS()

// One proposed operation on one record of a product table. Applied Edits are
// kept: they are the provenance of the product data.
export const govPipelineEdits = pgTable(
  'gov_pipeline_edits',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // The order Edits were proposed in, filled by the database. Review lists
    // them and apply writes them in it: the Edits of one batch were checked
    // one after the other, and a later one can depend on an earlier one.
    // (created_at cannot say: a batch is one transaction, so one timestamp.)
    seq: bigint('seq', { mode: 'number' }).generatedAlwaysAsIdentity(),
    runId: uuid('run_id')
      .notNull()
      .references(() => govPipelineRuns.id, { onDelete: 'cascade' }),
    // create: insert a row; update: set fields on a row; status: set only the
    // status of a row; merge: fold the row merge_source_id into target_id
    // (everything pointing at the source is re-pointed, then the source is
    // deleted), optionally setting fields on the target.
    operation: text('operation', { enum: GOV_PIPELINE_EDIT_OPERATIONS }).notNull(),
    // The product table written: gov_provisions, gov_initiatives, or
    // gov_initiative_provisions (the Provisions an Initiative targets).
    targetTable: text('target_table').notNull(),
    // The row written. Empty for a create until it is applied, then the id of
    // the new row. No foreign key: the table varies with target_table.
    targetId: uuid('target_id'),
    // merge only: the row that disappears into target_id.
    mergeSourceId: uuid('merge_source_id'),
    // The Candidate the Edit is about, when there is one.
    candidateId: uuid('candidate_id').references(() => govPipelineCandidates.id, {
      onDelete: 'set null',
    }),
    // Column name -> value, holding only the fields written. Checked against
    // the target table's columns before it is stored.
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    // Where each fact was read: payload field -> the URLs of the pages read
    // for it, or the string 'TO VERIFY' for a value recalled from memory.
    // { "starts_on": ["https://…"], "ends_on": "TO VERIFY" }. An update Edit
    // gives one for every payload field; so does any other Edit that gives
    // sources at all. One with a 'TO VERIFY' has confidence 0.5 at most.
    // Empty when the Edit's Candidate and its Mentions already say where it
    // comes from (a create).
    sources: jsonb('sources').$type<Record<string, string[] | 'TO VERIFY'>>().notNull().default({}),
    // The fields the Edit researched and leaves empty: field -> the reason, in
    // one sentence. { "starts_on": "No page read gives a start." }. Either no
    // page gives the value, or there is none to give (no bound on that side).
    // update Edits only, for fields that enrichment sets, that are empty on
    // the row and that the payload does not write. On an Initiative, "targets"
    // stands for its rows in gov_initiative_provisions. While such an Edit is
    // pending, approved or applied, the field no longer counts as lacking.
    leftEmpty: jsonb('left_empty').$type<Record<string, string>>().notNull().default({}),
    // What kind of fact the Edit writes, in free text ('identity', 'dates',
    // 'category', 'description'...). With confidence, the material for future
    // auto-approval rules.
    class: text('class').notNull(),
    // How sure the proposing agent is, 0 to 1. Review lists the least sure first.
    confidence: real('confidence').notNull(),
    // pending: waiting for a decision; approved: to be applied; applied:
    // written to the product table; rejected: never written.
    state: text('state', { enum: GOV_PIPELINE_EDIT_STATES }).notNull().default('pending'),
    // Who approved or rejected it, and when.
    decidedBy: text('decided_by'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    appliedAt: timestamp('applied_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_gov_pipeline_edits_run_id').on(table.runId),
    index('idx_gov_pipeline_edits_state').on(table.state),
    index('idx_gov_pipeline_edits_target').on(table.targetTable, table.targetId),
    index('idx_gov_pipeline_edits_candidate_id').on(table.candidateId),
    check(
      'gov_pipeline_edits_operation_check',
      sql`${table.operation} IN ('create', 'update', 'merge', 'status')`
    ),
    check(
      'gov_pipeline_edits_state_check',
      sql`${table.state} IN ('pending', 'approved', 'applied', 'rejected')`
    ),
    check(
      'gov_pipeline_edits_confidence_check',
      sql`${table.confidence} >= 0 AND ${table.confidence} <= 1`
    ),
  ]
).enableRLS()
