import { pgTable, text, uuid, timestamp, date, real, bigint, jsonb, index, check } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { inventorySweeps, inventoryCandidates } from './inventory'
import { enrichmentPasses, enrichmentGaps } from './enrichment'

// ============================================================================
// RESEARCH (research_)
//
// Edits: the only way researched data is written to the tables Pint shows,
// whichever pipeline proposes it. Meaning of Edit: GLOSSARY.md, "Pipeline".
// Why: docs/adr/0001-prod-is-the-source-of-truth.md.
//
// The app never reads or writes this table: RLS is on with no policy, so only
// the database owner (the scripts in tooling/scripts/research/) gets in.
// ============================================================================

export const RESEARCH_EDIT_OPERATIONS = ['create', 'update', 'merge', 'status', 'remove', 'target', 'figure', 'change', 'artifact'] as const
export const RESEARCH_EDIT_STATES = ['pending', 'approved', 'applied', 'rejected'] as const

// One proposed operation on one record Pint shows. Applied Edits are kept:
// they are the record of where each row came from.
export const researchEdits = pgTable(
  'research_edits',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // The order Edits were proposed in, filled by the database. Apply writes
    // them in it: a later Edit can depend on an earlier one.
    seq: bigint('seq', { mode: 'number' }).generatedAlwaysAsIdentity(),
    // create: insert a row; update: set title, tagline, Category or parent
    // on a row, or a field Enrichment fills (icon, on a Provision); status: set only the status of a row (it ended or was dropped
    // in the world; the row stays); merge: fold the row merge_source_id into
    // target_id, re-pointing everything that pointed at it; remove: delete a
    // row that was never right (its Candidate keeps a rejecting Verdict);
    // target: add, change the effect of, or remove one target of an
    // Initiative (target_id), a gov_initiative_provisions row; payload
    // { provision_id, effect }, effect null to remove it; figure: add,
    // correct or remove one Figure of the record, a gov_figures row; payload:
    // tooling/scripts/research/figures.mjs, with the quote it was read from;
    // change: the same for one of its Changes, a gov_changes row; payload:
    // tooling/scripts/research/changes.mjs; artifact: create, replace the
    // content of, or remove one of its Artifacts, a kno_artifacts row; payload:
    // tooling/scripts/research/artifacts.mjs.
    operation: text('operation', { enum: RESEARCH_EDIT_OPERATIONS }).notNull(),
    // The table written: gov_provisions or gov_initiatives.
    targetTable: text('target_table').notNull(),
    // The row written. Empty for a create until it is applied, then the id of
    // the new row. No foreign key: the table varies with target_table.
    targetId: uuid('target_id'),
    // merge only: the row that disappears into target_id.
    mergeSourceId: uuid('merge_source_id'),
    // Column name -> value. On a create, set over what comes from the Candidate.
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    // The Documents (sou_documents) that show what the Edit changes: required
    // on update and status, which change a record already made, except an
    // update that sets only icon (a choice by Pint's rules, not a fact). Applied, they
    // become sources of the record (gov_record_documents). No foreign key on
    // an array: checked when the Edit is proposed.
    documentIds: uuid('document_ids').array().notNull().default(sql`'{}'::uuid[]`),
    // The day the Document behind it bears (published or updated), when it
    // bears one: it dates the Change that applying the Edit writes
    // (gov_changes). Empty, the Change is dated by the day of fetching.
    dated: date('dated'),
    // How sure the proposer is, 0 to 1. Approval lists the least sure first.
    confidence: real('confidence').notNull(),
    // pending: waiting for the user; approved: to be applied; applied:
    // written; rejected: never written.
    state: text('state', { enum: RESEARCH_EDIT_STATES }).notNull().default('pending'),
    // Who proposed it: a person's name, or the name of the skill or agent.
    proposedBy: text('proposed_by').notNull(),
    // Where the Edit comes from, when the Inventory proposed it: the Sweep,
    // and the Candidate it is about.
    sweepId: uuid('sweep_id').references(() => inventorySweeps.id, { onDelete: 'set null' }),
    candidateId: uuid('candidate_id').references(() => inventoryCandidates.id, { onDelete: 'set null' }),
    // Where the Edit comes from, when Enrichment proposed it: the Pass, and
    // the Gap it fills. Rejecting it puts the Gap back to waiting for an answer.
    passId: uuid('pass_id').references(() => enrichmentPasses.id, { onDelete: 'set null' }),
    gapId: uuid('gap_id').references(() => enrichmentGaps.id, { onDelete: 'set null' }),
    // Who approved or rejected it, and when.
    decidedBy: text('decided_by'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    appliedAt: timestamp('applied_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_research_edits_state').on(table.state),
    index('idx_research_edits_target').on(table.targetTable, table.targetId),
    index('idx_research_edits_sweep_id').on(table.sweepId),
    index('idx_research_edits_candidate_id').on(table.candidateId),
    index('idx_research_edits_pass_id').on(table.passId),
    index('idx_research_edits_gap_id').on(table.gapId),
    check('research_edits_operation_check', sql`${table.operation} IN ('create', 'update', 'merge', 'status', 'remove', 'target', 'figure', 'change', 'artifact')`),
    check('research_edits_state_check', sql`${table.state} IN ('pending', 'approved', 'applied', 'rejected')`),
    check('research_edits_confidence_check', sql`${table.confidence} >= 0 AND ${table.confidence} <= 1`),
  ]
).enableRLS()
