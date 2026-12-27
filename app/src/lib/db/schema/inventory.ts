import { pgTable, text, uuid, timestamp, date, bigint, jsonb, uniqueIndex, index, check, primaryKey } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { entities, provisions, initiatives } from './government'
import { categories } from './taxonomy'
import { documents } from './sources'

// ============================================================================
// INVENTORY PIPELINE (inventory_)
//
// Staging tables of the Inventory: the pipeline that establishes which
// Provisions and Initiatives an Entity has and what counts as one of each.
// Meaning of Sweep, Checklist, Mention, Candidate and Verdict: GLOSSARY.md,
// "Pipeline". Design: issue #33.
//
// Every partial result of a Sweep is a row here with its own state, so a
// Sweep can stop after any step and be resumed from the tables.
//
// The app never reads or writes these tables: RLS is on with no policy, so
// only the database owner (the scripts in tooling/scripts/inventory/) gets
// in. Records Pint shows are written only through Edits (research.ts).
// ============================================================================

export const INVENTORY_CHECKLIST_OUTCOMES = ['read', 'unavailable', 'not-applicable'] as const
export const INVENTORY_DOCUMENT_CHANGES = ['new', 'changed', 'unchanged'] as const
export const INVENTORY_VERDICTS = ['provision', 'initiative', 'neither', 'other-entity'] as const
export const INVENTORY_WAITING_FOR = ['first-look', 'document', 'answer'] as const

// One pass of the Inventory over one Entity and one root Category.
export const inventorySweeps = pgTable(
  'inventory_sweeps',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entityId: uuid('entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    // Always a root of the Category tree; the scripts refuse any other node.
    // A Sweep covers everything beneath it.
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    // Who started it: a person's name, or the name of the skill or agent.
    startedBy: text('started_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    // A Sweep is open until the user has decided on what it proposed: empty
    // while open. An approved Sweep takes no more work; asking again for the
    // same Entity and Category starts a new one.
    approvedBy: text('approved_by'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
  },
  (table) => [
    // At most one open Sweep per Entity and root Category: two sessions
    // asking for the same one get the same row.
    uniqueIndex('inventory_sweeps_one_open')
      .on(table.entityId, table.categoryId)
      .where(sql`${table.approvedAt} IS NULL`),
  ]
).enableRLS()

// One place a Sweep sets out to look. The Checklist belongs to the Sweep: it
// is drawn up at its start and added to as it goes.
export const inventoryChecklistEntries = pgTable(
  'inventory_checklist_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sweepId: uuid('sweep_id')
      .notNull()
      .references(() => inventorySweeps.id, { onDelete: 'cascade' }),
    // The name of the place, unique in the Sweep: "Service catalogue",
    // "Programme of public works". A place, not a Document: one place can
    // yield hundreds of Documents.
    place: text('place').notNull(),
    // Where the place starts, when it has one address.
    url: text('url'),
    // How it ended. Empty while not done. read: its Documents were collected
    // and read for this Sweep's Category; unavailable: it could not be
    // obtained; not-applicable: this Entity has no such place.
    outcome: text('outcome', { enum: INVENTORY_CHECKLIST_OUTCOMES }),
    // One sentence, required unless the outcome is read.
    reason: text('reason'),
    // clock_timestamp, so entries added in one transaction keep their order.
    createdAt: timestamp('created_at', { withTimezone: true })
      .default(sql`clock_timestamp()`)
      .notNull(),
  },
  (table) => [
    uniqueIndex('inventory_checklist_entries_sweep_place_unique').on(table.sweepId, table.place),
    check('inventory_checklist_entries_outcome_check', sql`${table.outcome} IN ('read', 'unavailable', 'not-applicable')`),
  ]
).enableRLS()

// The Documents collected under a Checklist entry. A Document is stored once
// (sou_documents) however many Sweeps reach it; this row says that this Sweep
// consulted it, under which place.
export const inventoryChecklistEntryDocuments = pgTable(
  'inventory_checklist_entry_documents',
  {
    checklistEntryId: uuid('checklist_entry_id')
      .notNull()
      .references(() => inventoryChecklistEntries.id, { onDelete: 'cascade' }),
    documentId: uuid('document_id')
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    // What collecting the address found. new: its first Document; changed: its
    // text differs from its last Document, so this is a new one and the last
    // stays; unchanged: same text as its last Document, which is the one
    // linked, and nothing was stored.
    change: text('change', { enum: INVENTORY_DOCUMENT_CHANGES }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .default(sql`clock_timestamp()`)
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.checklistEntryId, table.documentId] })]
).enableRLS()

// One Document naming something. Append-only, no state and no kind: what the
// thing is, is decided on the Candidate. The same wording in the same
// Document is stored once.
export const inventoryMentions = pgTable(
  'inventory_mentions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // The snapshot the wording was read in. A page that later changes is
    // another Document, so a Mention always quotes text that is still stored.
    documentId: uuid('document_id')
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    // The exact words the Document uses for the thing.
    wording: text('wording').notNull(),
    // At most one sentence around the wording, when it helps judge.
    context: text('context'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .default(sql`clock_timestamp()`)
      .notNull(),
  },
  (table) => [uniqueIndex('inventory_mentions_document_wording_unique').on(table.documentId, table.wording)]
).enableRLS()

// The Mentions judged to be one thing of an Entity. Never deleted: a rejected
// Candidate stays so a later Sweep recognises the thing and stays silent.
export const inventoryCandidates = pgTable(
  'inventory_candidates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entityId: uuid('entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    // Where the thing sits in the Category tree, down to the leaf. Its root
    // says which Sweep judges it: a Candidate met by the Sweep of another
    // root is recorded as waiting and left for its own root's Sweep.
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    // Short stable handle, unique per Entity, fixed once set. Becomes the
    // slug of the record created from the Candidate. A Provision and an
    // Initiative sharing a name are two Candidates with two keys.
    key: text('key').notNull(),
    // Follows the rules on gov_provisions.title or gov_initiatives.title.
    title: text('title').notNull(),
    // Everything else it answers to: aliases, brand names, and the names of
    // small things that are data about it ("ZTL Isola" on "Zone a traffico
    // limitato"). Matching a new Mention depends on them, and they become the
    // record's other_names.
    names: text('names')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    // What the thing is. Empty until judged. provision, initiative: accepted,
    // a record Pint shows; neither: a plan, a campaign, a dataset, a private
    // thing, a planned Change; other-entity: governed or undertaken by
    // another Entity, named in other_entity. It never says that the
    // Candidate is waiting: that is waiting_for.
    verdict: text('verdict', { enum: INVENTORY_VERDICTS }),
    // One line saying why the Verdict. Required with one.
    reason: text('reason'),
    // other-entity only: the Entity it belongs to, by name. Nothing is
    // created under that Entity.
    otherEntity: text('other_entity'),
    // What the Candidate waits for, when it is open: it has no Verdict yet,
    // or has one and misses a fact. first-look: nobody has judged it;
    // document: a place that must be read first; answer: a question only the
    // user can settle. Empty when it waits for nothing.
    waitingFor: text('waiting_for', { enum: INVENTORY_WAITING_FOR }),
    // For document: the place to read. For answer: the question, in one line.
    waitingOn: text('waiting_on'),
    // tagline, status: copied into the record when it is created. Same
    // meaning and values as on gov_provisions or gov_initiatives. status is
    // set only when a Document read states it, and is never researched.
    tagline: text('tagline'),
    status: text('status'),
    // Initiatives only: the day the Administration first named the end
    // state, when a Document read states it. The Administration in office
    // that day launched the Initiative.
    firstNamedOn: date('first_named_on'),
    // Provisions only. The key of the Candidate it sits under: same Entity,
    // itself judged a Provision.
    parentKey: text('parent_key'),
    // Identifiers in outside registries, by scheme: { "wikidata": "Q3832826" }.
    externalIds: jsonb('external_ids').$type<Record<string, string>>().notNull().default({}),
    // The record, once there is one: set when the create Edit for this
    // Candidate is applied.
    provisionId: uuid('provision_id').references(() => provisions.id, { onDelete: 'set null' }),
    initiativeId: uuid('initiative_id').references(() => initiatives.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('inventory_candidates_entity_key_unique').on(table.entityId, table.key),
    index('idx_inventory_candidates_category_id').on(table.categoryId),
    index('idx_inventory_candidates_provision_id').on(table.provisionId),
    index('idx_inventory_candidates_initiative_id').on(table.initiativeId),
    check('inventory_candidates_verdict_check', sql`${table.verdict} IN ('provision', 'initiative', 'neither', 'other-entity')`),
    check('inventory_candidates_waiting_for_check', sql`${table.waitingFor} IN ('first-look', 'document', 'answer')`),
    // Judged, or open and saying what it waits for.
    check('inventory_candidates_judged_or_waiting', sql`${table.verdict} IS NOT NULL OR ${table.waitingFor} IS NOT NULL`),
  ]
).enableRLS()

// The Mentions behind a Candidate. One Mention can back two Candidates: the
// same words can name a Provision and the Initiative that delivers it.
export const inventoryCandidateMentions = pgTable(
  'inventory_candidate_mentions',
  {
    candidateId: uuid('candidate_id')
      .notNull()
      .references(() => inventoryCandidates.id, { onDelete: 'cascade' }),
    mentionId: uuid('mention_id')
      .notNull()
      .references(() => inventoryMentions.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.candidateId, table.mentionId] })]
).enableRLS()

// What happened in a Sweep, one line per thing done. Written by the scripts
// themselves on every write, never by the agent running the Sweep, so it is
// complete. `pnpm inventory sweep report` prints it.
export const inventorySweepLog = pgTable(
  'inventory_sweep_log',
  {
    // Also the order of the lines.
    seq: bigint('seq', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    sweepId: uuid('sweep_id')
      .notNull()
      .references(() => inventorySweeps.id, { onDelete: 'cascade' }),
    at: timestamp('at', { withTimezone: true })
      .default(sql`clock_timestamp()`)
      .notNull(),
    // What was done, as noun.verb: sweep.started, checklist.unavailable,
    // document.collected, document.read, candidate.recorded, edit.applied...
    action: text('action').notNull(),
    // The line a person reads.
    message: text('message').notNull(),
    // The ids and values behind the line.
    detail: jsonb('detail').$type<Record<string, unknown>>().notNull().default({}),
  },
  (table) => [index('idx_inventory_sweep_log_sweep_id').on(table.sweepId)]
).enableRLS()
