/**
 * Edits: the only way researched data is written to the tables Pint shows
 * (docs/adr/0001-prod-is-the-source-of-truth.md). An Edit is proposed by a
 * pipeline, approved or rejected by the user, and applied here. Applied Edits
 * are kept as the record of where each row came from. Vocabulary:
 * GLOSSARY.md, "Pipeline". Field meanings: app/src/lib/db/schema/research.ts.
 *
 * Nine operations: `create` (the record of a Candidate the Inventory
 * accepted), and, on a record that exists, `update`, `status`, `merge`,
 * `remove`, `target` (one of an Initiative's targets), `figure` (one of
 * its Figures, figures.mjs), `change` (one of its Changes, changes.mjs) and
 * `artifact` (one of its Artifacts, artifacts.mjs). The Inventory proposes them from a Sweep, Enrichment from a Pass
 * (an `update` that fills a Gap). Each refuses a record that does not exist, when proposed and
 * again when applied.
 *
 * Every function takes `db`, a connected pg client (../db/target.mjs).
 */

import { one, all, insert, update, inTransaction, isoDay, isDay } from '../db/sql.mjs'
import {
  linkRecordDocuments,
  linkSources,
  findCategory,
  checkAnnounced,
} from '../inventory/store.mjs'
import { STATUSES, RECORD_OF, KIND_OF, TAGLINE_MAX, otherNames } from '../inventory/records.mjs'
import { checkIcon, iconWarnings } from './icons.mjs'
import { figurePayload, figureNeedsNoDocument, writeFigure } from './figures.mjs'
import { changePayload, changeNeedsNoDocument, writeChange, recordMove, dropRepeatedChanges } from './changes.mjs'
import { artifactPayload, artifactNeedsNoDocument, writeArtifact, deleteArtifacts, dropRepeatedArtifacts } from './artifacts.mjs'

// The operations on one row that hangs off a record, each with its rules in its own module.
const ROWS = {
  figure: { check: figurePayload, needsNoDocument: figureNeedsNoDocument, write: writeFigure },
  change: { check: changePayload, needsNoDocument: changeNeedsNoDocument, write: writeChange },
  artifact: { check: artifactPayload, needsNoDocument: artifactNeedsNoDocument, write: writeArtifact },
}

// A record as approval shows it: id, title, slug.
const label = (column) => `COALESCE(
  (SELECT jsonb_build_object('id', id, 'title', title, 'slug', slug) FROM gov_provisions WHERE id = ${column}),
  (SELECT jsonb_build_object('id', id, 'title', title, 'slug', slug) FROM gov_initiatives WHERE id = ${column}))`

const EDIT = `
  SELECT e.*,
         CASE WHEN c.id IS NULL THEN NULL ELSE jsonb_build_object(
           'id', c.id, 'key', c.key, 'title', c.title, 'names', c.names, 'verdict', c.verdict, 'reason', c.reason) END AS candidate,
         ${label('e.target_id')} AS target,
         ${label('e.merge_source_id')} AS merge_source
  FROM research_edits e LEFT JOIN inventory_candidates c ON c.id = e.candidate_id`

// An Edit a Pass proposed is part of that Pass's story, the same way
// (enrichment_pass_log, read by Enrichment's passReport).
async function logToPassOf(db, edit, step, title) {
  if (!edit.pass_id) return
  await insert(db, 'enrichment_pass_log', {
    pass_id: edit.pass_id,
    action: `edit.${step}`,
    message: `${edit.operation} ${title} in ${edit.target_table}: ${step}`,
    detail: { edit_id: edit.id, gap_id: edit.gap_id, target_id: edit.target_id ?? null },
  })
}

// What the pipelines do when the user rejects an Edit they proposed
// (onEditRejected).
const rejectedHooks = []

/**
 * Have `hook(db, edit)` called, in decideEdits' transaction, for each Edit
 * the user rejects: how a pipeline keeps a rejection from being silently
 * lost (Enrichment puts the Edit's Gap back to waiting for an answer). A
 * withdrawn Edit (withdrawEdits) calls nothing.
 */
export function onEditRejected(hook) {
  if (!rejectedHooks.includes(hook)) rejectedHooks.push(hook)
}

// An Edit a Sweep proposed is part of that Sweep's story: each step of its life
// is a line in the Sweep's log (inventory_sweep_log, read by the Inventory's
// sweepReport). An Edit with no Sweep leaves none.
async function logToSweep(db, edit, step, title) {
  if (!edit.sweep_id) return
  await insert(db, 'inventory_sweep_log', {
    sweep_id: edit.sweep_id,
    action: `edit.${step}`,
    message: `${edit.operation} ${title} in ${edit.target_table}: ${step}`,
    detail: { edit_id: edit.id, candidate_id: edit.candidate_id, target_id: edit.target_id ?? null },
  })
}

/**
 * The Administration of an Entity in office on a day (YYYY-MM-DD): the one
 * whose term holds it, the later when two terms touch. @returns its row
 * (id, name), or nothing.
 */
export function administrationOn(db, entityId, day) {
  return one(
    db,
    `SELECT id, name FROM gov_administrations WHERE entity_id = $1 AND term_start::date <= $2::date
       AND (term_end IS NULL OR $2::date < term_end::date) ORDER BY term_start DESC LIMIT 1`,
    [entityId, day]
  )
}

// The Administration an Initiative's first-named day gives it: refused when
// none of its Entity's covers the day (adding Administrations is not
// research's).
async function launchedBy(db, row, day) {
  if (day === null) return null
  const launched = await administrationOn(db, row.entity_id, day)
  if (!launched) {
    const { name } = await one(db, `SELECT name FROM gov_entities WHERE id = $1`, [row.entity_id])
    throw new Error(`No Administration of ${name} in office on ${day}: the first-named day of "${row.title}" waits for one`)
  }
  return launched
}

// The parent Candidate of a child Provision: same Entity, itself judged a Provision.
async function parentOf(db, candidate) {
  const parent = await one(db, `SELECT * FROM inventory_candidates WHERE entity_id = $1 AND key = $2`, [candidate.entity_id, candidate.parent_key])
  if (parent?.verdict !== 'provision') throw new Error(`Candidate "${candidate.key}": its parent "${candidate.parent_key}" is not a Candidate judged a Provision`)
  return parent
}

// The row a create Edit inserts for its Candidate: what the Inventory knows of
// the record. A status or a first-named day the Inventory did not read is
// left out, and nothing is assumed in its place. With `applying`, the parent's
// record is looked up, and must exist by then.
async function recordFromCandidate(db, candidate, { applying = false } = {}) {
  const { table } = RECORD_OF[candidate.verdict]
  const record = { entity_id: candidate.entity_id, title: candidate.title, slug: candidate.key, category_id: candidate.category_id }
  record.other_names = otherNames(candidate.names, candidate.title)
  if (candidate.tagline) record.tagline = candidate.tagline
  if (candidate.status) record.status = candidate.status
  if (table === 'gov_initiatives' && candidate.first_named_on) {
    record.first_named_on = candidate.first_named_on
    // The Administration in office the day the end state was first named launched it.
    const launched = await administrationOn(db, candidate.entity_id, candidate.first_named_on)
    if (launched) record.administration_id = launched.id
  }
  if (candidate.parent_key) {
    const parent = await parentOf(db, candidate)
    if (applying) {
      if (!parent.provision_id) throw new Error(`Candidate "${candidate.key}": its parent "${parent.key}" has no record yet: apply the parent's create first`)
      record.parent_id = parent.provision_id
    }
  }
  const taken = await one(db, `SELECT id FROM ${table} WHERE entity_id = $1 AND slug = $2`, [record.entity_id, record.slug])
  if (taken) throw new Error(`Candidate "${candidate.key}": ${table} already has a row with that slug for the Entity`)
  return { table, record }
}

// A record of the tables Edits write, by id. @returns { table, row }, or nothing.
async function findRecord(db, id) {
  for (const table of Object.keys(KIND_OF)) {
    const row = await one(db, `SELECT * FROM ${table} WHERE id = $1`, [id])
    if (row) return { table, row }
  }
}

// The record an Edit on an existing record is about: target_id, or the record
// of its Candidate. Refused when there is none.
async function targetOf(db, { target_id, candidate }) {
  const id = target_id ?? candidate?.provision_id ?? candidate?.initiative_id
  if (!id) throw new Error(candidate ? `Candidate "${candidate.key}" has no record` : 'Name the record: target_id or candidate_id')
  const found = await findRecord(db, id)
  if (!found) throw new Error(`No record ${id} in gov_provisions or gov_initiatives`)
  return found
}

// The Documents an Edit names, each checked. Required on update and status,
// except an update that sets only judged fields: a choice by Pint's rules, not
// a fact a Document states.
async function checkDocuments(db, operation, ids = [], payload = {}) {
  const judgedOnly = operation === 'update' && Object.keys(payload).length && Object.keys(payload).every((f) => JUDGED.includes(f))
  // A target added or changed is read in a Document; one removed was never right.
  const shown =
    ['update', 'status'].includes(operation) ||
    (operation === 'target' && payload.effect != null) ||
    (operation in ROWS && !ROWS[operation].needsNoDocument(payload))
  if (shown && !ids.length && !judgedOnly) {
    throw new Error(`A ${operation} Edit names the Documents that show it (document_ids)`)
  }
  for (const id of ids) {
    if (!(await one(db, `SELECT 1 FROM sou_documents WHERE id = $1`, [id]))) throw new Error(`No Document ${id}`)
  }
}

// What an update may set on a record, as columns, by table: its identity and
// its place, and the fields Enrichment fills on that kind of record. Status
// has its own Edit.
const UPDATABLE = {
  gov_provisions: ['title', 'other_names', 'tagline', 'category_id', 'parent_id', 'icon', 'relevance', 'description', 'starts_on', 'ends_on'],
  gov_initiatives: [
    'title',
    'other_names',
    'tagline',
    'category_id',
    'relevance',
    'description',
    'started_on',
    'target_on',
    'ended_on',
    'first_named_on',
    'planned_cost',
    'actual_cost',
    'currency',
  ],
}

// The days an update may set, as YYYY-MM-DD.
const DAYS = ['starts_on', 'ends_on', 'started_on', 'target_on', 'ended_on', 'first_named_on']

/** The costs an update may set on an Initiative: whole units of its currency. */
export const COSTS = ['planned_cost', 'actual_cost']

// A description is 2 to 4 plain sentences (the Enrichment skill's read step):
// held to this many characters.
export const DESCRIPTION_MAX = 600

// A value as stored or given, comparable: a day as YYYY-MM-DD, absent as null.
const comparable = (v) => JSON.stringify(isoDay(v) ?? null)

// Fields set by Pint's rules rather than read in a Document: an update that
// sets only these needs no Documents.
const JUDGED = ['icon', 'relevance']

/** The levels of relevance, highest first (GLOSSARY.md, "Relevance"; its rubric is the Enrichment skill's judge-relevance.md). */
export const RELEVANCE_LEVELS = [4, 3, 2, 1]

/** Whether an Edit sets a relevance: approved on its ranked list (Enrichment's rankedRelevance), not in the approval table. */
export const isRelevance = (edit) => edit.operation === 'update' && 'relevance' in edit.payload

// What a create's payload may set over what comes from its Candidate: a
// wording or a Category corrected at approval. Status and first-named day come
// from the Candidate alone (read in a Document), and the rest is the record's
// identity.
const CREATE_SETS = ['title', 'tagline', 'category_id']

// The payload of a create, checked, with category_id as an id.
async function createPayload(db, payload) {
  const unknown = Object.keys(payload).filter((f) => !CREATE_SETS.includes(f))
  if (unknown.length) {
    throw new Error(
      `A create sets only ${CREATE_SETS.join(', ')} over its Candidate's (status and first-named day come from the Candidate): not ${unknown.join(', ')}`
    )
  }
  const checked = { ...payload }
  if ('category_id' in checked) checked.category_id = (await findCategory(db, checked.category_id)).id
  if (checked.tagline && checked.tagline.length > TAGLINE_MAX) throw new Error(`Tagline of ${checked.tagline.length} characters, over ${TAGLINE_MAX}`)
  return checked
}

// The payload of an update, checked, with category_id as an id (a key or a
// title is accepted) and parent_id a Provision of the same Entity.
async function updatePayload(db, { table, row }, payload) {
  const fields = Object.keys(payload)
  const unknown = fields.filter((f) => !UPDATABLE[table].includes(f))
  if (unknown.length) throw new Error(`An update of a ${KIND_OF[table]} sets only ${UPDATABLE[table].join(', ')}: not ${unknown.join(', ')}`)
  const checked = { ...payload }
  if ('icon' in checked) await checkIcon(db, row, checked.icon)
  if ('relevance' in checked && !RELEVANCE_LEVELS.includes(checked.relevance)) throw new Error(`relevance ${JSON.stringify(checked.relevance)}: a level from 1 to 4`)
  if ('other_names' in checked) {
    if (!Array.isArray(checked.other_names) || checked.other_names.some((n) => typeof n !== 'string')) throw new Error('other_names is the whole list of names, ["Area B", ...]')
    checked.other_names = otherNames(checked.other_names, checked.title ?? row.title)
  }
  if ('category_id' in checked) checked.category_id = (await findCategory(db, checked.category_id)).id
  if (checked.tagline && checked.tagline.length > TAGLINE_MAX) throw new Error(`Tagline of ${checked.tagline.length} characters, over ${TAGLINE_MAX}`)
  if (checked.description && checked.description.length > DESCRIPTION_MAX) {
    throw new Error(`Description of ${checked.description.length} characters, over ${DESCRIPTION_MAX}: 2 to 4 plain sentences`)
  }
  for (const f of fields.filter((f) => DAYS.includes(f))) {
    const day = checked[f]
    if (day !== null && !isDay(day)) throw new Error(`${f} "${day}" is not a day as YYYY-MM-DD`)
  }
  for (const f of fields.filter((f) => COSTS.includes(f))) {
    if (checked[f] !== null && !(Number.isSafeInteger(checked[f]) && checked[f] >= 0)) throw new Error(`${f} ${checked[f]}: a cost is a whole number of units of its currency, 0 or more`)
  }
  if ('currency' in checked && checked.currency !== null && !/^[A-Z]{3}$/.test(checked.currency)) throw new Error(`currency "${checked.currency}" is not an ISO 4217 code (EUR)`)
  const currency = 'currency' in checked ? checked.currency : row.currency
  if (fields.some((f) => COSTS.includes(f) && checked[f] !== null) && !currency) throw new Error(`${row.title} has no currency: a cost names it (currency, EUR)`)
  if ('first_named_on' in checked) await launchedBy(db, row, checked.first_named_on)
  if (checked.parent_id) {
    if (checked.parent_id === row.id) throw new Error('A Provision cannot be its own parent')
    const parent = await one(db, `SELECT entity_id FROM gov_provisions WHERE id = $1`, [checked.parent_id])
    if (!parent) throw new Error(`No record ${checked.parent_id} in gov_provisions to be the parent`)
    if (parent.entity_id !== row.entity_id) throw new Error('A parent is a Provision of the same Entity')
  }
  // pg reads a bigint (a cost) as a string.
  const current = (f) => (COSTS.includes(f) && row[f] !== null ? Number(row[f]) : row[f])
  const changed = Object.fromEntries(Object.entries(checked).filter(([f, v]) => comparable(current(f)) !== comparable(v)))
  if (!Object.keys(changed).length) throw new Error(`An update that writes nothing: ${row.title} already has these values`)
  return changed
}

// What an Initiative can do to a Provision it targets.
export const EFFECTS = ['creates', 'changes', 'ends']

// The payload of a target Edit, checked: { provision_id, effect }, effect
// null to remove the target. Refused when it writes nothing (the row is
// already so, or there is none to remove) or another target Edit of the same
// pair waits. @returns the payload, and the row it changes, if any.
async function targetPayload(db, { table, row }, payload, { applying = false } = {}) {
  if (table !== 'gov_initiatives') throw new Error(`A target Edit is on an Initiative: ${row.title} is a ${KIND_OF[table]}`)
  const unknown = Object.keys(payload).filter((f) => !['provision_id', 'effect'].includes(f))
  if (unknown.length || !('effect' in payload)) throw new Error('A target Edit sets { provision_id, effect }, effect null to remove the target')
  const { provision_id, effect } = payload
  const provision = provision_id && (await one(db, `SELECT id, title FROM gov_provisions WHERE id = $1`, [provision_id]))
  if (!provision) throw new Error(`No Provision ${provision_id} to be a target`)
  if (effect !== null && !EFFECTS.includes(effect)) throw new Error(`effect "${effect}": creates, changes or ends (null removes the target)`)
  const existing = await one(db, `SELECT id, effect FROM gov_initiative_provisions WHERE initiative_id = $1 AND provision_id = $2`, [row.id, provision.id])
  if (effect === null && !existing) throw new Error(`${provision.title} is not a target of ${row.title}: nothing to remove`)
  if (existing && existing.effect === effect) throw new Error(`${row.title} already ${effect} ${provision.title}`)
  if (!applying) {
    const waiting = await one(
      db,
      `SELECT id FROM research_edits WHERE operation = 'target' AND target_id = $1 AND payload ->> 'provision_id' = $2 AND state IN ('pending', 'approved')`,
      [row.id, provision.id]
    )
    if (waiting) throw new Error(`${row.title} already has a target Edit waiting for ${provision.title} (${waiting.id})`)
  }
  return { payload: { provision_id: provision.id, effect }, existing }
}

// A record given status announced passes the test its Candidate would.
const checkAnnouncedRecord = async (db, { table, row, status }) =>
  checkAnnounced(db, { kind: KIND_OF[table], status, candidateIds: await candidatesOf(db, table, row.id), entityId: row.entity_id, what: `"${row.title}"` })

const candidatesOf = async (db, table, recordId) =>
  (await all(db, `SELECT id FROM inventory_candidates WHERE ${RECORD_OF[KIND_OF[table]].link} = $1`, [recordId])).map((c) => c.id)

// Check one proposed Edit. @returns the research_edits row to store.
async function checked(db, { operation, candidate_id, target_id, merge_source_id, gap_id, confidence, payload = {}, document_ids = [], dated }) {
  const candidate = candidate_id ? await one(db, `SELECT * FROM inventory_candidates WHERE id = $1`, [candidate_id]) : undefined
  if (candidate_id && !candidate) throw new Error(`No Candidate ${candidate_id}`)
  await checkDocuments(db, operation, document_ids, payload)
  if (dated && !isDay(dated)) throw new Error(`dated "${dated}" is not a day as YYYY-MM-DD`)
  const base = { operation, candidate_id: candidate?.id ?? null, gap_id: gap_id ?? null, payload, confidence, document_ids, dated: dated ?? null }

  if (operation === 'create') {
    if (!candidate) throw new Error('A create Edit is made from a Candidate: candidate_id')
    const target = RECORD_OF[candidate.verdict]
    if (!target) {
      throw new Error(`Candidate "${candidate.key}" is ${candidate.verdict ?? `waiting for ${candidate.waiting_for}`}: only one judged a Provision or an Initiative gets a record`)
    }
    if (candidate[target.link]) throw new Error(`Candidate "${candidate.key}" already has its record`)
    const waiting = await one(
      db,
      `SELECT id FROM research_edits WHERE candidate_id = $1 AND operation = 'create' AND state IN ('pending', 'approved')`,
      [candidate.id]
    )
    if (waiting) throw new Error(`Candidate "${candidate.key}" already has a create Edit waiting (${waiting.id})`)
    const { record } = await recordFromCandidate(db, candidate)
    await checkAnnounced(db, { kind: candidate.verdict, status: record.status, candidateIds: [candidate.id], entityId: candidate.entity_id, what: `"${candidate.title}"` })
    return { ...base, payload: await createPayload(db, payload), target_table: target.table }
  }

  const onRecord = ['update', 'status', 'merge', 'remove', 'target', 'figure', 'change', 'artifact']
  if (!onRecord.includes(operation)) throw new Error(`Operation "${operation}": one of create, ${onRecord.join(', ')}`)
  const target = await targetOf(db, { target_id, candidate })
  const stored = { ...base, target_table: target.table, target_id: target.row.id }

  if (operation === 'update') {
    const changes = await updatePayload(db, target, payload)
    // Not stored: told to the proposer, and shown again at approval.
    const warnings = 'icon' in changes ? await iconWarnings(db, target.row, changes.icon) : []
    return { ...stored, payload: changes, warnings }
  }

  if (operation === 'target') return { ...stored, payload: (await targetPayload(db, target, payload)).payload }

  if (operation in ROWS) return { ...stored, payload: (await ROWS[operation].check(db, target, payload, { documentIds: document_ids })).payload }

  if (operation === 'status') {
    if (Object.keys(payload).join() !== 'status') throw new Error('A status Edit sets only "status"')
    const kind = KIND_OF[target.table]
    if (!STATUSES[kind].includes(payload.status)) throw new Error(`status "${payload.status}" is not one a ${kind} can have (${STATUSES[kind].join(', ')})`)
    if (payload.status === target.row.status) throw new Error(`A status Edit that writes nothing: ${target.row.title} is already ${payload.status}`)
    await checkAnnouncedRecord(db, { ...target, status: payload.status })
    return stored
  }

  if (Object.keys(payload).length) throw new Error(`A ${operation} Edit has no payload`)

  if (operation === 'merge') {
    if (!merge_source_id) throw new Error('A merge names the record that goes: merge_source_id')
    if (merge_source_id === target.row.id) throw new Error('A record cannot be merged into itself')
    const source = await findRecord(db, merge_source_id)
    if (!source) throw new Error(`No record ${merge_source_id} in gov_provisions or gov_initiatives`)
    if (source.table !== target.table) throw new Error('A merge folds records of one kind: a Provision into a Provision, an Initiative into an Initiative')
    if (source.row.entity_id !== target.row.entity_id) throw new Error('A merge folds records of one Entity')
    return { ...stored, merge_source_id }
  }

  // remove: the record's Candidates keep what they are, a rejecting Verdict.
  const keeping = await all(
    db,
    `SELECT key, verdict FROM inventory_candidates WHERE ${RECORD_OF[KIND_OF[target.table]].link} = $1
       AND (verdict IS NULL OR verdict NOT IN ('neither', 'other-entity'))`,
    [target.row.id]
  )
  if (keeping.length) {
    throw new Error(`${target.row.title} is still the record of ${keeping.map((c) => `"${c.key}" (${c.verdict ?? 'no Verdict'})`).join(', ')}: re-record its Candidate with a rejecting Verdict (neither or other-entity) and the reason first`)
  }
  return stored
}

/**
 * Propose Edits. Each is checked before it is stored, and one bad Edit stores
 * none. They are applied in the order given.
 * @param {{ by: string, sweepId?: string, passId?: string, edits: object[] }} options
 *   by: who proposes. sweepId, passId: the Sweep or the Pass that proposes
 *   them, when one does.
 *   Each Edit: { operation, candidate_id?, target_id?, merge_source_id?,
 *   gap_id?, confidence, payload?, document_ids?, dated? }
 *   gap_id: the Gap of the Pass the Edit fills.
 *   operation:
 *   - create: the record of an accepted Candidate (candidate_id), which has
 *     none yet and no create waiting. The row starts from the Candidate
 *     (Entity, title, slug = key, its other names, tagline, Category, parent's record; status
 *     and first-named day when read, from the Candidate alone); the payload may
 *     set title, tagline or category_id (an id, key or title) over it.
 *   - update, status, merge, remove: on an existing record, named by
 *     target_id or as candidate_id's record.
 *   - update: payload sets title, other_names (the whole list), tagline, category_id (an id, key or title),
 *     description (at most DESCRIPTION_MAX characters), relevance (1 to 4); on a Provision
 *     parent_id (a Provision of the Entity), icon (a spec from the
 *     vocabulary, checked by icons.mjs), starts_on, ends_on; on an Initiative
 *     started_on, target_on, ended_on, first_named_on (days as YYYY-MM-DD),
 *     planned_cost, actual_cost (whole units, 0 or more; the record has a
 *     currency or the Edit sets one) and currency (ISO 4217). Applying
 *     first_named_on also sets administration_id to the Entity's
 *     Administration in office that day; refused, proposed or applied, when
 *     none is. A field on the other kind of record is refused. document_ids
 *     required, except when it sets only judged fields (icon, relevance).
 *   - target: on an Initiative, payload { provision_id, effect }: adds the
 *     Provision as a target (any Entity's) with its effect (EFFECTS), changes
 *     the effect of one it has, or, effect null, removes it. Refused when it
 *     writes nothing or another target Edit of the pair waits. document_ids
 *     required, except to remove.
 *   - figure: one Figure of the record, on both kinds: payload { label, value,
 *     unit, standing, day?, position?, quote } adds it, with figure_id
 *     corrects it, { figure_id, value: null } removes it (figurePayload,
 *     figures.mjs). The first of document_ids is the one the quote is in;
 *     required, except to remove a Figure or only move its position.
 *   - change: one Change of the record, on both kinds: payload { kind, date,
 *     description, type?, seen?, field?, old_value?, new_value?,
 *     initiative_id?, quote } adds it, with change_id corrects it,
 *     { change_id, kind: null } removes it (changePayload, changes.mjs). The
 *     quote is in the first of document_ids; required, except to remove.
 *   - artifact: one Artifact of the record, on both kinds: payload { title,
 *     description?, type, content: { columns, rows }, as_of, note } creates it;
 *     { artifact_id, content, as_of, note } replaces its content, whole;
 *     { artifact_id, content: null } removes it (artifactPayload,
 *     artifacts.mjs). document_ids, all those the table is built from,
 *     required, except to remove.
 *   - status: payload { status } only, one the kind can have; document_ids
 *     required. The record stays.
 *   - merge: merge_source_id, a record of the same kind and Entity, goes;
 *     everything that pointed at it points at target_id.
 *   - remove: deletes the record; refused while a Candidate of it is not
 *     re-recorded with a rejecting Verdict (neither, other-entity).
 *   Any Edit giving an Initiative status announced needs a Mention of one of
 *   its Candidates published outside the Entity.
 *   document_ids: Documents that show the change; applied, they become
 *   sources of the record.
 *   dated: the day the Document bears (YYYY-MM-DD), when it bears one: it
 *   dates the Change that applying the Edit writes (applyEdits).
 *   confidence: 0 to 1, how sure the proposer is.
 * @returns the Edits as stored, pending, each with `warnings`: lines the
 *   proposer should read (an icon that looks like a sibling's), not stored.
 */
export async function proposeEdits(db, { by, sweepId, passId, edits }) {
  return inTransaction(db, async () => {
    const stored = []
    for (const proposed of edits) {
      const { warnings = [], ...edit } = await checked(db, proposed)
      const { id } = await insert(db, 'research_edits', { ...edit, proposed_by: by, sweep_id: sweepId ?? null, pass_id: passId ?? null })
      const done = await one(db, `${EDIT} WHERE e.id = $1`, [id])
      await logToSweep(db, done, 'proposed', titleOf(done))
      await logToPassOf(db, done, 'proposed', titleOf(done))
      stored.push({ ...done, warnings })
    }
    return stored
  })
}

// What an Edit is about, in a few words.
const titleOf = (edit) =>
  edit.operation === 'merge'
    ? `${edit.merge_source?.title ?? edit.merge_source_id} into ${edit.target?.title ?? edit.target_id}`
    : (edit.candidate?.title ?? edit.target?.title ?? edit.target_id)

/**
 * Pending Edits for approval, least sure first, then as proposed, each with
 * its `candidate` (key, title, verdict, reason).
 * @param {{ sweepId?: string, passId?: string }} options  only those a Sweep, or a Pass, proposed.
 */
export function pendingEdits(db, { sweepId, passId } = {}) {
  return all(
    db,
    `${EDIT} WHERE e.state = 'pending' AND ($1::uuid IS NULL OR e.sweep_id = $1) AND ($2::uuid IS NULL OR e.pass_id = $2)
     ORDER BY e.confidence, e.seq`,
    [sweepId ?? null, passId ?? null]
  )
}

/**
 * The pending Edits of the approval table, in its order: pendingEdits without
 * those of relevance, which the user decides on their ranked list.
 */
export const tableEdits = async (db, scope) => (await pendingEdits(db, scope)).filter((e) => !isRelevance(e))

/**
 * Approve or reject pending Edits: the ones named, or all pending Edits of a
 * Sweep or a Pass. Deciding writes nothing to the tables Pint shows. Each
 * Edit rejected is handed to the pipelines' hooks (onEditRejected).
 * @param {{ ids?: string[], sweepId?: string, passId?: string, decision: 'approved'|'rejected', by: string }} options
 * @returns the Edits decided, with who decided and when.
 */
export async function decideEdits(db, { ids, sweepId, passId, decision, by }) {
  if (!['approved', 'rejected'].includes(decision)) throw new Error(`Decision "${decision}": approved or rejected`)
  if (!ids && !sweepId && !passId) throw new Error('Name the Edits to decide, or the Sweep or Pass that proposed them')
  return inTransaction(db, async () => {
    const decided = await all(
      db,
      `UPDATE research_edits SET state = $1, decided_by = $2, decided_at = now()
       WHERE state = 'pending' AND (id = ANY($3::uuid[]) OR sweep_id = $4 OR pass_id = $5) RETURNING id`,
      [decision, by, ids ?? [], sweepId ?? null, passId ?? null]
    )
    const edits = await all(db, `${EDIT} WHERE e.id = ANY($1::uuid[]) ORDER BY e.seq`, [decided.map((e) => e.id)])
    for (const edit of edits) {
      await logToSweep(db, edit, decision, titleOf(edit))
      await logToPassOf(db, edit, decision, titleOf(edit))
      if (decision === 'rejected') for (const hook of rejectedHooks) await hook(db, edit)
    }
    return edits
  })
}

/**
 * Withdraw pending Edits: their proposer replaces them, so the user never
 * decides them. Stored as rejected, by the proposer, and logged as
 * withdrawn; no pipeline reacts as to a rejection (onEditRejected).
 * @param {{ ids: string[], by: string }} options  by: the proposer withdrawing them.
 * @returns the Edits withdrawn.
 */
export async function withdrawEdits(db, { ids, by }) {
  return inTransaction(db, async () => {
    const withdrawn = await all(
      db,
      `UPDATE research_edits SET state = 'rejected', decided_by = $1, decided_at = now() WHERE state = 'pending' AND id = ANY($2::uuid[]) RETURNING id`,
      [by, ids]
    )
    const edits = await all(db, `${EDIT} WHERE e.id = ANY($1::uuid[]) ORDER BY e.seq`, [withdrawn.map((e) => e.id)])
    for (const edit of edits) {
      await logToSweep(db, edit, 'withdrawn', titleOf(edit))
      await logToPassOf(db, edit, 'withdrawn', titleOf(edit))
    }
    return edits
  })
}

/**
 * "Approve everything above this line": approve a Sweep's pending Edits in
 * the approval table's order (tableEdits: least sure first, then as
 * proposed), up to and including the Edit named. The ones below stay pending,
 * and so do relevance Edits, which are not in the table (isRelevance).
 * @param {{ sweepId?: string, passId?: string, editId: string, by: string }} options
 *   the Sweep or the Pass whose table it is.
 * @returns the Edits approved, in the table's order.
 */
export async function approveThrough(db, { sweepId, passId, editId, by }) {
  if ((!sweepId && !passId) || !editId) throw new Error('Name the Sweep or the Pass, and the Edit that is the line')
  const table = await tableEdits(db, { sweepId, passId })
  const line = table.findIndex((e) => e.id === editId)
  if (line < 0) throw new Error(`Edit ${editId} is not a pending Edit of ${sweepId ? `Sweep ${sweepId}` : `Pass ${passId}`}`)
  const ids = table.slice(0, line + 1).map((e) => e.id)
  const decided = await decideEdits(db, { ids, decision: 'approved', by })
  return ids.map((id) => decided.find((e) => e.id === id))
}

// Point everything that refers to record `from` of `table` at record `to`:
// every foreign key to the table, found in the catalog (Candidates of both
// pipelines, children's parent, an Initiative's targets, sources), and the
// references that are not foreign keys. A reference `to` already has (the same
// Document as a source, the same target) is dropped.
const POLYMORPHIC = [
  ['gov_changes', 'target_type', 'target_id'],
  ['tax_taggables', 'taggable_type', 'taggable_id'],
  ['disc_posts', 'target_type', 'target_id'],
]

async function repoint(db, table, from, to) {
  const references = await all(
    db,
    `SELECT cl.relname AS table, att.attname AS column
     FROM pg_constraint con
     JOIN pg_class cl ON cl.oid = con.conrelid
     JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = con.conkey[1]
     WHERE con.contype = 'f' AND con.confrelid = $1::regclass`,
    [table]
  )
  const places = [
    ...references.map((r) => [r.table, r.column, '']),
    ...POLYMORPHIC.map(([t, typeColumn, idColumn]) => [t, idColumn, ` AND "${typeColumn}" = '${KIND_OF[table]}'`]),
  ]
  for (const [place, column, andType] of places) {
    for (const { id } of await all(db, `SELECT id FROM ${place} WHERE "${column}" = $1${andType}`, [from])) {
      await db.query('SAVEPOINT repoint')
      try {
        await db.query(`UPDATE ${place} SET "${column}" = $2 WHERE id = $1`, [id, to])
        await db.query('RELEASE SAVEPOINT repoint')
      } catch (error) {
        if (error.code !== '23505') throw error // not a duplicate
        await db.query('ROLLBACK TO SAVEPOINT repoint')
        await db.query(`DELETE FROM ${place} WHERE id = $1`, [id])
      }
    }
    // A child of the record that goes, now under the one that stays, is not its own parent.
    if (place === table) await db.query(`UPDATE ${table} SET "${column}" = NULL WHERE id = $1 AND "${column}" = $1`, [to])
  }
}

// Delete a record that was never right. What hangs off it by foreign key goes
// with it or lets go (the database's rules); its tags, Changes and Artifacts go too.
// Refused while people discuss it: their posts are not research's to delete.
async function removeRecord(db, table, id) {
  const kind = KIND_OF[table]
  const posts = await one(db, `SELECT count(*)::int AS n FROM disc_posts WHERE target_type = $1 AND target_id = $2`, [kind, id])
  if (posts.n) throw new Error(`${posts.n} discussion post${posts.n === 1 ? '' : 's'} point at ${id}: a record people discuss is not removed`)
  await db.query(`DELETE FROM tax_taggables WHERE taggable_type = $1 AND taggable_id = $2`, [kind, id])
  await db.query(`DELETE FROM gov_changes WHERE target_type = $1 AND target_id = $2`, [kind, id])
  await deleteArtifacts(db, table, id)
  await db.query(`DELETE FROM ${table} WHERE id = $1`, [id])
}

// A Provision given a new parent: its Candidates say the same (parent_key),
// so the Inventory and the record agree and the next Sweep finds it arranged.
// A parent that has no Candidate leaves them as they are.
async function followParent(db, provisionId, parentId) {
  const parent = parentId
    ? await one(db, `SELECT key FROM inventory_candidates WHERE provision_id = $1 AND verdict = 'provision' ORDER BY created_at LIMIT 1`, [parentId])
    : { key: null }
  if (!parent) return
  await db.query(`UPDATE inventory_candidates SET parent_key = $2, updated_at = now() WHERE provision_id = $1 AND parent_key IS DISTINCT FROM $2`, [
    provisionId,
    parent.key,
  ])
}

// The fields whose replacement is a Change of the record, and its kind.
const CHANGES = {
  gov_provisions: { status: 'status', ends_on: 'status' },
  gov_initiatives: { status: 'status', target_on: 'postponed', planned_cost: 'cost' },
}

// History builds up by itself: write a Change for each of those fields the
// Edit gives another value. Filling an empty field is Pint learning a fact,
// not the world changing, and emptying one is a correction: neither is a
// Change. `row`: the record before the Edit. Dated by the day the Document
// bears, else by the last day one was fetched, and marked as seen that day.
// A move the record's timeline already tells is not written twice.
async function recordChanges(db, { table, row }, edit) {
  for (const [field, kind] of Object.entries(CHANGES[table])) {
    const before = isoDay(row[field])
    const after = edit.payload[field]
    if (before == null || after == null || String(before) === String(after)) continue
    const fetched = await one(
      db,
      `SELECT max(coalesce(fetched_at, created_at) AT TIME ZONE 'UTC')::date::text AS day FROM sou_documents WHERE id = ANY($1::uuid[])`,
      [edit.document_ids]
    )
    const move = { kind, field, old_value: String(before), new_value: String(after), date: isoDay(edit.dated) ?? fetched.day, seen: !edit.dated }
    await recordMove(db, { table, row }, move, edit.document_ids)
  }
}

// Write one approved Edit on an existing record, in the caller's transaction.
// The record is looked up again: one gone since it was proposed is refused.
async function writeOnRecord(db, edit) {
  const found = await findRecord(db, edit.target_id)
  if (!found || found.table !== edit.target_table) throw new Error(`Edit ${edit.id}: No record ${edit.target_id} in ${edit.target_table}`)
  if (edit.operation === 'update' || edit.operation === 'status') {
    await checkAnnouncedRecord(db, { ...found, status: edit.payload.status })
    const derived = 'first_named_on' in edit.payload ? { administration_id: (await launchedBy(db, found.row, edit.payload.first_named_on))?.id ?? null } : {}
    // A record given one of its other names as title no longer has it among them.
    if ('title' in edit.payload || 'other_names' in edit.payload) {
      derived.other_names = otherNames(edit.payload.other_names ?? found.row.other_names, edit.payload.title ?? found.row.title)
    }
    await update(db, found.table, found.row.id, { ...edit.payload, ...derived, updated_at: new Date() })
    await recordChanges(db, found, edit)
    if ('parent_id' in edit.payload) await followParent(db, found.row.id, edit.payload.parent_id)
    await linkSources(db, KIND_OF[found.table], found.row.id, edit.document_ids)
  } else if (edit.operation === 'target') {
    const { payload, existing } = await targetPayload(db, found, edit.payload, { applying: true })
    if (payload.effect === null) await db.query(`DELETE FROM gov_initiative_provisions WHERE id = $1`, [existing.id])
    else if (existing) await update(db, 'gov_initiative_provisions', existing.id, { effect: payload.effect })
    else await insert(db, 'gov_initiative_provisions', { initiative_id: found.row.id, ...payload })
    await linkSources(db, KIND_OF[found.table], found.row.id, edit.document_ids)
  } else if (edit.operation in ROWS) {
    await ROWS[edit.operation].write(db, found, edit)
    await linkSources(db, KIND_OF[found.table], found.row.id, edit.document_ids)
  } else if (edit.operation === 'merge') {
    const source = await findRecord(db, edit.merge_source_id)
    if (!source) throw new Error(`Edit ${edit.id}: No record ${edit.merge_source_id} to merge`)
    await dropRepeatedChanges(db, source, found)
    await dropRepeatedArtifacts(db, source, found)
    await repoint(db, found.table, edit.merge_source_id, found.row.id)
    await update(db, found.table, found.row.id, { other_names: otherNames([...found.row.other_names, ...source.row.other_names], found.row.title) })
    await db.query(`DELETE FROM ${found.table} WHERE id = $1`, [edit.merge_source_id])
    await linkSources(db, KIND_OF[found.table], found.row.id, edit.document_ids)
  } else {
    await removeRecord(db, found.table, found.row.id)
  }
  return found.row
}

/**
 * Write approved Edits to the tables Pint shows, one transaction each, in the
 * order they were proposed: the ones named, or the approved Edits of a Sweep.
 * Edits that are not approved are left alone, so applying again writes
 * nothing. A create also links the new record to the Documents its
 * Candidate's Mentions are in; an update, status or merge, to the Documents
 * it names. An update that sets the parent also sets parent_key on the
 * record's Candidates. One that replaces a filled status, target_on,
 * planned_cost or a Provision's ends_on also writes the Change that records it
 * (recordChanges). An Edit whose record no longer exists is refused.
 * @param {{ ids?: string[], sweepId?: string, passId?: string }} options
 * @returns the Edits applied, each with the `target_id` of the row written.
 */
export async function applyEdits(db, { ids, sweepId, passId }) {
  if (!ids && !sweepId && !passId) throw new Error('Name the Edits to apply, or the Sweep or Pass that proposed them')
  const approved = await all(
    db,
    `SELECT * FROM research_edits WHERE state = 'approved' AND (id = ANY($1::uuid[]) OR sweep_id = $2 OR pass_id = $3) ORDER BY seq`,
    [ids ?? [], sweepId ?? null, passId ?? null]
  )
  const applied = []
  for (const edit of approved) {
    await inTransaction(db, async () => {
      let targetId = edit.target_id
      let title
      if (edit.operation === 'create') {
        const candidate = await one(db, `SELECT * FROM inventory_candidates WHERE id = $1`, [edit.candidate_id])
        const { table, record } = await recordFromCandidate(db, candidate, { applying: true })
        await checkAnnounced(db, { kind: candidate.verdict, status: record.status, candidateIds: [candidate.id], entityId: candidate.entity_id, what: `"${candidate.title}"` })
        const corrected = await createPayload(db, edit.payload)
        const row = await insert(db, table, { ...record, ...corrected, other_names: otherNames(record.other_names, corrected.title ?? record.title) })
        await update(db, 'inventory_candidates', candidate.id, { [RECORD_OF[candidate.verdict].link]: row.id, updated_at: new Date() })
        await linkRecordDocuments(db, candidate.id, edit.sweep_id)
        ;[targetId, title] = [row.id, row.title]
      } else {
        title = (await writeOnRecord(db, edit)).title
      }
      const done = await update(db, 'research_edits', edit.id, { state: 'applied', target_id: targetId, applied_at: new Date() })
      await logToSweep(db, done, 'applied', title)
      await logToPassOf(db, done, 'applied', title)
    })
    applied.push(await one(db, `${EDIT} WHERE e.id = $1`, [edit.id]))
  }
  return applied
}
