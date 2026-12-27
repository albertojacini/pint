import { pgTable, text, uuid, timestamp, bigint, jsonb, uniqueIndex, unique, index, check, primaryKey } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { entities } from './government'
import { categories } from './taxonomy'
import { documents } from './sources'

// ============================================================================
// ENRICHMENT PIPELINE (enrichment_)
//
// Staging tables of Enrichment: the pipeline that describes the Provisions
// and Initiatives the Inventory has accepted. Meaning of Pass and Gap:
// GLOSSARY.md, "Pipeline". Design: issues #60 and #55.
//
// The fields a Pass sets out to fill are a list in git
// (tooling/scripts/enrichment/fields.mjs), not a table. Values reach the
// records only through Edits (research.ts), which carry the Pass and the Gap
// they came from.
//
// The app never reads or writes these tables: RLS is on with no policy, so
// only the database owner (the scripts in tooling/scripts/enrichment/) gets in.
// ============================================================================

export const ENRICHMENT_GAP_OUTCOMES = ['proposed', 'confirmed', 'not-found', 'no-fit', 'not-applicable', 'waiting'] as const
export const ENRICHMENT_WAITING_FOR = ['document', 'answer'] as const

// One run of Enrichment over one Entity and one root Category.
export const enrichmentPasses = pgTable(
  'enrichment_passes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entityId: uuid('entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    // Always a root of the Category tree. A Pass covers the records beneath it.
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    // Who started it: a person's name, or the name of the skill or agent.
    startedBy: text('started_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    // Open until the user has decided on what it proposed: no Edit pending and
    // every Gap with an outcome. Empty while open.
    approvedBy: text('approved_by'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
  },
  (table) => [
    // At most one open Pass per Entity and root Category.
    uniqueIndex('enrichment_passes_one_open')
      .on(table.entityId, table.categoryId)
      .where(sql`${table.approvedAt} IS NULL`),
  ]
).enableRLS()

// One field of one record that a Pass sets out to fill. Made when the Pass
// starts, for each field of the field list that is empty on the record or out
// of date, and accounted for by the end of the Pass.
export const enrichmentGaps = pgTable(
  'enrichment_gaps',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    passId: uuid('pass_id')
      .notNull()
      .references(() => enrichmentPasses.id, { onDelete: 'cascade' }),
    // The record: gov_provisions or gov_initiatives, and its id. No foreign
    // key: the table varies.
    recordTable: text('record_table').notNull(),
    recordId: uuid('record_id').notNull(),
    // The field, as named in the field list (the record's column; `targets`,
    // an Initiative's gov_initiative_provisions rows, and `figures`,
    // `changes` and `artifacts`, a record's gov_figures, gov_changes and
    // kno_artifacts rows, each row its own Edit).
    field: text('field').notNull(),
    // Empty until accounted for. proposed: a value, with its Edit (the Edit
    // carries gap_id); confirmed: a value the record already has, so no Edit,
    // a read one's Documents linked as sources directly (set by the store, not
    // the reader); not-found: a read field no consulted Document states
    // (consulted_ids); no-fit: a judged field nothing in its vocabulary fits
    // (reason: the missing entry); not-applicable: the field does not apply
    // (reason); waiting: for a Document or an answer (waiting_for, waiting_on).
    outcome: text('outcome', { enum: ENRICHMENT_GAP_OUTCOMES }),
    // Why not-applicable, or what is missing from the vocabulary for no-fit.
    reason: text('reason'),
    // waiting only. document: waiting_on says what the Document should hold,
    // and where; answer: waiting_on is the question to the user.
    waitingFor: text('waiting_for', { enum: ENRICHMENT_WAITING_FOR }),
    waitingOn: text('waiting_on'),
    // proposed: the value, as the Edit's payload sets it on the column.
    value: jsonb('value'),
    // A read value: the exact wording it was taken from, and its Document.
    // The store refuses a quote the Document's text does not hold.
    quote: text('quote'),
    documentId: uuid('document_id').references(() => documents.id, { onDelete: 'set null' }),
    // The Documents looked in: required on not-found.
    consultedIds: uuid('consulted_ids').array().notNull().default(sql`'{}'::uuid[]`),
    // A composed value (a description, a tagline): the Documents it is written from, in
    // place of a quote.
    citedIds: uuid('cited_ids').array().notNull().default(sql`'{}'::uuid[]`),
    // What other Documents read for the Gap say, when they disagree with the
    // value: [{ value, quote, document_id, url, tier, dated }]. On waiting,
    // every reading, the contradiction the user settles.
    superseded: jsonb('superseded'),
    // What the outcome rested on, taken when the Pass is approved, so a
    // repeated Pass knows whether anything changed since: for a judged field,
    // { vocabulary: <hash> }, or { rubric: <version> }, the rubric the value
    // was judged by, taken when it is recorded; for a read field, { documents: <hash of the
    // latest snapshot of each address among the record's sources and the
    // Documents consulted or collected for the Gap>, status }, and for an
    // open-ended one (figures, changes, artifacts) the record's relevance.
    basis: jsonb('basis').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .default(sql`clock_timestamp()`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique('enrichment_gaps_pass_record_field_unique').on(table.passId, table.recordTable, table.recordId, table.field),
    index('idx_enrichment_gaps_record').on(table.recordTable, table.recordId),
    check('enrichment_gaps_record_table_check', sql`${table.recordTable} IN ('gov_provisions', 'gov_initiatives')`),
    check(
      'enrichment_gaps_outcome_check',
      sql`${table.outcome} IN ('proposed', 'confirmed', 'not-found', 'no-fit', 'not-applicable', 'waiting')`
    ),
    check('enrichment_gaps_waiting_for_check', sql`${table.waitingFor} IN ('document', 'answer')`),
    check('enrichment_gaps_waiting', sql`(${table.outcome} = 'waiting') = (${table.waitingFor} IS NOT NULL)`),
  ]
).enableRLS()

// A Document collected for a Gap: why the Pass fetched it. One fetch often
// serves several Gaps of a record. The Inventory's counterpart is
// inventory_checklist_entry_documents.
export const enrichmentGapDocuments = pgTable(
  'enrichment_gap_documents',
  {
    gapId: uuid('gap_id')
      .notNull()
      .references(() => enrichmentGaps.id, { onDelete: 'cascade' }),
    documentId: uuid('document_id')
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    // What collecting it found: a new address, a changed text (a new
    // Document), or the address's last Document unchanged.
    change: text('change', { enum: ['new', 'changed', 'unchanged'] }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .default(sql`clock_timestamp()`)
      .notNull(),
  },
  (table) => [
    primaryKey({ name: 'enrichment_gap_documents_pkey', columns: [table.gapId, table.documentId] }),
    index('idx_enrichment_gap_documents_document_id').on(table.documentId),
    check('enrichment_gap_documents_change_check', sql`${table.change} IN ('new', 'changed', 'unchanged')`),
  ]
).enableRLS()

// What happened in a Pass, one line per thing done. Written by the scripts on
// every write, never by the agent running the Pass. `pnpm enrichment pass
// report` prints it.
export const enrichmentPassLog = pgTable(
  'enrichment_pass_log',
  {
    seq: bigint('seq', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    passId: uuid('pass_id')
      .notNull()
      .references(() => enrichmentPasses.id, { onDelete: 'cascade' }),
    at: timestamp('at', { withTimezone: true })
      .default(sql`clock_timestamp()`)
      .notNull(),
    // noun.verb: pass.started, gap.opened, gap.proposed, edit.rejected...
    action: text('action').notNull(),
    message: text('message').notNull(),
    detail: jsonb('detail').$type<Record<string, unknown>>().notNull().default({}),
  },
  (table) => [index('idx_enrichment_pass_log_pass_id').on(table.passId)]
).enableRLS()
