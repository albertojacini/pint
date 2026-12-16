/**
 * The Enrichment pipeline's store: the only code that writes the
 * enrichment_* tables. It validates and stores what the steps of a Pass
 * produce and never judges. Vocabulary: GLOSSARY.md, "Pipeline". Field
 * meanings: app/src/lib/db/schema/enrichment.ts. Design: issues #60, #55.
 *
 * Built like the Inventory's store (../inventory/store.mjs): every function
 * takes `db`, a connected pg client (../db/target.mjs), can be repeated with
 * the same input without storing anything twice, and logs each write in the
 * Pass's log, which `passReport` reads back.
 *
 * Values reach the records only through Edits (../research/edits.mjs): a Gap
 * recorded as proposed proposes its Edit here, carrying the Pass and the Gap.
 */

import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { one, all, update, insert, inTransaction, inATransaction } from '../db/sql.mjs'
import { findEntity, findCategory, KIND_OF } from '../inventory/store.mjs'
import {
  checkQuote,
  describeDocument,
  fetchDocument,
  supplyDocument as supplyText,
  ownSites,
  TIERS,
} from '../documents/store.mjs'
import { proposeEdits, decideEdits, administrationOn } from '../research/edits.mjs'
import { FIELDS, TABLE_OF, fieldOf } from './fields.mjs'

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))

// ============================================================================
// Passes
// ============================================================================

const PASS = `
  SELECT s.id, s.started_by, s.created_at, s.approved_by, s.approved_at, s.approved_at IS NULL AS open,
         jsonb_build_object('id', e.id, 'name', e.name, 'slug', e.slug) AS entity,
         jsonb_build_object('id', c.id, 'key', c.key, 'title', c.title) AS category
  FROM enrichment_passes s
  JOIN gov_entities e ON e.id = s.entity_id
  JOIN tax_categories c ON c.id = s.category_id`

async function passById(db, passId) {
  const pass = await one(db, `${PASS} WHERE s.id = $1`, [passId])
  if (!pass) throw new Error(`No Pass ${passId}`)
  return pass
}

// The Pass, refused when it is no longer open: an approved Pass takes no more work.
async function openPass(db, passId) {
  const pass = await passById(db, passId)
  if (!pass.open) throw new Error(`Pass ${passId} is approved: start a new one`)
  return pass
}

/** Append a line to a Pass's log. */
export const logToPass = (db, passId, action, message, detail = {}) =>
  insert(db, 'enrichment_pass_log', { pass_id: passId, action, message, detail })

// The ids of a root Category and every Category beneath it.
const UNDER = `WITH RECURSIVE down AS (SELECT id FROM tax_categories WHERE id = $2
                                     UNION ALL SELECT t.id FROM tax_categories t JOIN down ON t.parent_id = down.id)`

// An Initiative's targets, the field `targets` (fields.mjs): [{ provision_id,
// effect }], or null when it has none. `i` is the Initiative's alias.
const TARGETS = `(SELECT jsonb_agg(jsonb_build_object('provision_id', t.provision_id, 'effect', t.effect) ORDER BY t.provision_id)
                  FROM gov_initiative_provisions t WHERE t.initiative_id = i.id)`

// The records of an Entity of one kind under a root: what a Pass covers. Only
// records that exist, so only what the Inventory accepted. An Initiative
// comes with its `targets`.
const recordsUnder = (db, table, entityId, rootId) =>
  all(
    db,
    `${UNDER} SELECT i.*${table === 'gov_initiatives' ? `, ${TARGETS} AS targets` : ''} FROM ${table} i
     WHERE entity_id = $1 AND category_id IN (SELECT id FROM down) ORDER BY title, id`,
    [entityId, rootId]
  )

// What a field's outcomes on a record rest on now: for a judged field, its
// vocabulary as it stands; for a read field, the record's Documents (its
// sources) and its status. A Gap closed on another basis is looked at again:
// a "not found" when a Document has been added to the record since, a "not
// applicable" when the status has moved.
const vocabularies = new Map()
async function basisOf(db, entry, table, recordId) {
  if (entry.vocabulary) {
    if (!vocabularies.has(entry.vocabulary)) {
      const hash = createHash('sha256').update(readFileSync(ROOT + entry.vocabulary)).digest('hex').slice(0, 16)
      vocabularies.set(entry.vocabulary, { vocabulary: hash })
    }
    return vocabularies.get(entry.vocabulary)
  }
  const link = `${KIND_OF[table]}_id`
  const { documents, status } = await one(
    db,
    `SELECT (SELECT coalesce(string_agg(document_id::text, ',' ORDER BY document_id), '') FROM gov_record_documents WHERE ${link} = $1) AS documents,
            (SELECT status FROM ${table} WHERE id = $1) AS status`,
    [recordId]
  )
  return { documents: createHash('sha256').update(documents).digest('hex').slice(0, 16), status }
}

// Two values alike, objects whatever their keys' order (jsonb orders them its own way).
const stable = (v) =>
  Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' && !(v instanceof Date) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])])) : v
const same = (a, b) => JSON.stringify(stable(a ?? null)) === JSON.stringify(stable(b ?? null))
const filled = (v) => v !== null && v !== undefined && !(typeof v === 'string' && !v.trim())

// Whether a record's field needs a Gap in a new Pass: empty, or filled and out
// of date; and not settled by an earlier Pass's Gap (not found, no fit, not
// applicable) on the same basis.
async function needsGap(db, entry, table, record) {
  if (filled(record[entry.field]) && !entry.outOfDate?.(record)) return false
  const last = await one(
    db,
    `SELECT g.outcome, g.basis FROM enrichment_gaps g JOIN enrichment_passes p ON p.id = g.pass_id
     WHERE g.record_table = $1 AND g.record_id = $2 AND g.field = $3 AND p.approved_at IS NOT NULL
     ORDER BY p.approved_at DESC LIMIT 1`,
    [table, record.id, entry.field]
  )
  return !(last && ['not-found', 'no-fit', 'not-applicable'].includes(last.outcome) && same(last.basis, await basisOf(db, entry, table, record.id)))
}

// Make the Gaps of a Pass from the field list. A field that does not apply to
// a record is made already accounted for, not applicable.
async function makeGaps(db, pass) {
  let made = 0
  for (const entry of FIELDS) {
    const table = TABLE_OF[entry.record]
    for (const record of await recordsUnder(db, table, pass.entity.id, pass.category.id)) {
      if (!(await needsGap(db, entry, table, record))) continue
      const notApplicable = entry.notApplicable?.(record) ?? null
      const gap = await one(
        db,
        `INSERT INTO enrichment_gaps (pass_id, record_table, record_id, field, outcome, reason, basis)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING RETURNING id`,
        [pass.id, table, record.id, entry.field, notApplicable ? 'not-applicable' : null, notApplicable, notApplicable ? await basisOf(db, entry, table, record.id) : null]
      )
      if (!gap) continue
      made++
      await logToPass(db, pass.id, 'gap.opened', `${record.title}: ${entry.field}${notApplicable ? `, not applicable: ${notApplicable}` : ''}`, {
        gap_id: gap.id,
        record_table: table,
        record_id: record.id,
        field: entry.field,
      })
    }
  }
  return made
}

/**
 * The open Pass of an Entity and a root Category: the one already open, or a
 * new one, with its Gaps made from the field list (fields.mjs): one per field
 * of each record under the root that is empty, or filled and out of date,
 * and not left not found, no fit or not applicable by an earlier Pass on the
 * same basis. At most one open Pass per Entity and root, so this is also how
 * an interrupted Pass is resumed. Refused while a Sweep of the same Entity and
 * root is open: its approval may merge or remove the records.
 * @param {{ entity: string, category: string, by: string }} options
 *   entity: id, slug or name. category: id, key or title of a root Category.
 *   by: who is asking, a person's name or the name of the skill or agent.
 * @returns the Pass, with its `entity`, its `category` and `open`.
 */
export async function startPass(db, { entity, category, by }) {
  const e = await findEntity(db, entity)
  const c = await findCategory(db, category)
  if (c.parent_id) throw new Error(`"${c.title}" is not a root Category: a Pass covers one root Category and everything beneath it`)
  const sweep = await one(db, `SELECT id FROM inventory_sweeps WHERE entity_id = $1 AND category_id = $2 AND approved_at IS NULL`, [e.id, c.id])
  if (sweep) throw new Error(`A Sweep of ${e.name}, ${c.title} is open (${sweep.id}): approve it before a Pass describes its records`)
  return inTransaction(db, async () => {
    const started = await one(
      db,
      `INSERT INTO enrichment_passes (entity_id, category_id, started_by) VALUES ($1, $2, $3)
       ON CONFLICT (entity_id, category_id) WHERE approved_at IS NULL DO NOTHING RETURNING id`,
      [e.id, c.id, by]
    )
    if (started) {
      await logToPass(db, started.id, 'pass.started', `Pass of ${e.name}, ${c.title}, started by ${by}`)
      const pass = await passById(db, started.id)
      await makeGaps(db, pass)
      return pass
    }
    const open = await one(db, `SELECT id FROM enrichment_passes WHERE entity_id = $1 AND category_id = $2 AND approved_at IS NULL`, [e.id, c.id])
    await logToPass(db, open.id, 'pass.resumed', `Resumed by ${by}`)
    return passById(db, open.id)
  })
}

/**
 * Whether a Pass of an Entity and a root Category is open: a Sweep of the
 * same is refused meanwhile (../inventory/store.mjs, startSweep).
 * @returns the open Pass's id, or nothing.
 */
export async function openPassOn(db, { entityId, categoryId }) {
  return (await one(db, `SELECT id FROM enrichment_passes WHERE entity_id = $1 AND category_id = $2 AND approved_at IS NULL`, [entityId, categoryId]))?.id
}

/**
 * Close a Pass: the user has decided on what it proposed. Refused while a Gap
 * has no outcome, or an Edit of the Pass is pending, or approved and not
 * applied. An approved Pass takes no more work.
 * @param {{ passId: string, by: string }} options  by: who approved.
 * @returns the Pass, no longer open.
 */
export async function approvePass(db, { passId, by }) {
  const pass = await passById(db, passId)
  if (!pass.open) throw new Error(`Pass ${passId} is already approved, by ${pass.approved_by}`)
  const { open } = await one(db, `SELECT count(*)::int AS open FROM enrichment_gaps WHERE pass_id = $1 AND outcome IS NULL`, [passId])
  if (open) throw new Error(`Pass ${passId} has ${open} Gap${open === 1 ? '' : 's'} with no outcome`)
  const { pending, unapplied } = await one(
    db,
    `SELECT count(*) FILTER (WHERE state = 'pending')::int AS pending, count(*) FILTER (WHERE state = 'approved')::int AS unapplied
     FROM research_edits WHERE pass_id = $1`,
    [passId]
  )
  if (pending) throw new Error(`Pass ${passId} has ${pending} pending Edit${pending === 1 ? '' : 's'}: approve or reject them first`)
  if (unapplied) throw new Error(`Pass ${passId} has ${unapplied} approved Edit${unapplied === 1 ? '' : 's'} not applied: apply them first`)
  return inTransaction(db, async () => {
    // What each outcome rests on, as the Pass leaves the records: its applied
    // Edits' Documents are sources and its statuses are set by now, so a
    // repeated Pass with nothing new reopens nothing.
    for (const gap of await all(db, `SELECT id, record_table, record_id, field FROM enrichment_gaps WHERE pass_id = $1`, [passId])) {
      const basis = await basisOf(db, fieldOf(gap.record_table, gap.field), gap.record_table, gap.record_id)
      await db.query(`UPDATE enrichment_gaps SET basis = $2 WHERE id = $1`, [gap.id, basis])
    }
    // The database's clock, as created_at's: a later Sweep or Pass is compared with it.
    await db.query(`UPDATE enrichment_passes SET approved_by = $2, approved_at = now() WHERE id = $1`, [passId, by])
    await logToPass(db, passId, 'pass.approved', `Approved by ${by}`)
    return passById(db, passId)
  })
}

// ============================================================================
// Gaps
// ============================================================================

export const GAP_OUTCOMES = ['proposed', 'confirmed', 'not-found', 'no-fit', 'not-applicable', 'waiting']
// confirmed is the store's: a value proposed that the record already has.
const RECORDED = GAP_OUTCOMES.filter((o) => o !== 'confirmed')
export const GAP_WAITING_FOR = ['document', 'answer']

// A Gap with its record (id, title, slug, Category, the field's current
// value) and its latest Edit.
const GAP = `
  SELECT g.id, g.pass_id, g.record_table, g.record_id, g.field, g.outcome, g.reason, g.waiting_for, g.waiting_on,
         g.value, g.quote, g.document_id, g.consulted_ids, g.cited_ids, g.superseded, g.basis, g.created_at, g.updated_at,
         jsonb_build_object('id', r.id, 'title', r.title, 'slug', r.slug, 'entity_id', r.entity_id, 'value', r.j -> g.field,
                            'category', jsonb_build_object('id', k.id, 'key', k.key, 'title', k.title)) AS record,
         (SELECT jsonb_build_object('id', e.id, 'state', e.state, 'payload', e.payload, 'confidence', e.confidence,
                                    'proposed_by', e.proposed_by)
          FROM research_edits e WHERE e.gap_id = g.id ORDER BY e.seq DESC LIMIT 1) AS edit
  FROM enrichment_gaps g
  JOIN LATERAL (SELECT p.id, p.title, p.slug, p.entity_id, p.category_id, to_jsonb(p) AS j FROM gov_provisions p
                WHERE p.id = g.record_id AND g.record_table = 'gov_provisions'
                UNION ALL
                SELECT i.id, i.title, i.slug, i.entity_id, i.category_id, to_jsonb(i) || jsonb_build_object('targets', ${TARGETS}) FROM gov_initiatives i
                WHERE i.id = g.record_id AND g.record_table = 'gov_initiatives') r ON true
  LEFT JOIN tax_categories k ON k.id = r.category_id`

async function gapById(db, gapId) {
  const gap = await one(db, `${GAP} WHERE g.id = $1`, [gapId])
  if (!gap) throw new Error(`No Gap ${gapId}`)
  return gap
}

/**
 * A Pass's Gaps, in the order made, each with its `record` (id, title, slug,
 * Category, the field's current `value`) and its latest `edit` (id, state,
 * payload, confidence, proposed_by).
 * @param {{ outcome?: string }} [filter]  outcome: one of GAP_OUTCOMES, or
 *   'open' for those with none yet.
 */
export function passGaps(db, passId, { outcome } = {}) {
  if (outcome && outcome !== 'open' && !GAP_OUTCOMES.includes(outcome)) throw new Error(`Outcome "${outcome}": open or one of ${GAP_OUTCOMES.join(', ')}`)
  return all(
    db,
    `${GAP} WHERE g.pass_id = $1
       AND ($2::text IS NULL OR ($2 = 'open' AND g.outcome IS NULL) OR g.outcome = $2)
     ORDER BY g.created_at, g.id`,
    [passId, outcome ?? null]
  )
}

// The fields of a Gap an outcome sets; the others are cleared.
const OUTCOME_FIELDS = ['outcome', 'reason', 'waiting_for', 'waiting_on', 'value', 'quote', 'document_id', 'consulted_ids', 'cited_ids', 'superseded']
const ARRAYS = ['consulted_ids', 'cited_ids']

// What an outcome must say for itself.
async function checkOutcome(db, entry, gap, o) {
  const where = `Gap ${gap.record.title}: ${gap.field}`
  if (!RECORDED.includes(o.outcome)) throw new Error(`${where}: outcome "${o.outcome}" is not one of ${RECORDED.join(', ')}`)
  if (o.outcome === 'not-found') {
    if (entry.kind === 'judged') throw new Error(`${where} is judged: it is proposed or no fit, never not found`)
    if (!o.consulted_ids?.length) throw new Error(`${where}: not found needs the Documents consulted (consulted_ids)`)
  }
  if (o.outcome === 'no-fit') {
    if (entry.kind !== 'judged') throw new Error(`${where} is read: a miss is not found, with the Documents consulted`)
    if (!o.reason?.trim()) throw new Error(`${where}: no fit needs the missing vocabulary entry described (reason)`)
  }
  if (o.outcome === 'not-applicable' && !o.reason?.trim()) throw new Error(`${where}: not applicable needs the reason`)
  if (o.outcome === 'waiting') {
    if (!GAP_WAITING_FOR.includes(o.waiting_for)) throw new Error(`${where}: waiting_for is one of ${GAP_WAITING_FOR.join(', ')}`)
    if (!o.waiting_on?.trim()) {
      throw new Error(`${where}: ${o.waiting_for === 'answer' ? 'put the question in waiting_on' : 'say in waiting_on what the Document should hold, and where'}`)
    }
  }
  if (o.outcome === 'proposed') {
    if (o.value === undefined || o.value === null) throw new Error(`${where}: proposed needs the value`)
    if (typeof o.confidence !== 'number') throw new Error(`${where}: proposed needs the confidence, 0 to 1`)
    if (entry.kind === 'read' && entry.composed && !o.cited_ids?.length) throw new Error(`${where} is composed from Documents: name them (cited_ids)`)
    if (gap.field === 'targets') {
      // Each target is read on its own, in its own Document.
      if (!Array.isArray(o.value) || !o.value.length) throw new Error(`${where}: the targets found, [{ provision_id, effect, document_id, quote }]`)
      for (const t of o.value) {
        if (!t.provision_id || !t.effect) throw new Error(`${where}: each target has its provision_id and effect`)
        if (o.answered) continue
        if (!t.document_id) throw new Error(`${where}: each target names its Document (document_id)`)
        await checkQuote(db, t.document_id, t.quote)
      }
    } else if (entry.kind === 'read' && !entry.composed && !o.answered) {
      if (!o.document_id) throw new Error(`${where}: a read value names its Document (document_id)`)
      await checkQuote(db, o.document_id, o.quote)
    }
  }
  for (const id of [...(o.consulted_ids ?? []), ...(o.cited_ids ?? []), ...(o.document_id ? [o.document_id] : [])]) {
    if (!(await one(db, `SELECT 1 FROM sou_documents WHERE id = $1`, [id]))) throw new Error(`No Document ${id}`)
  }
}

// Two Documents of one tier dated this close are "of about the same date".
const SAME_DATE_DAYS = 31

const daysBetween = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000

/**
 * Settle what the Documents read for a Gap say (`readings`), when they may
 * disagree: a higher Publisher tier wins (official > verified > unverified);
 * within the top tier the most recent Document wins, and the values it
 * replaces are noted on the Gap (superseded); two official Documents of about
 * the same date that contradict each other make the Gap wait for an answer.
 * Each reading's quote is checked against its Document.
 * @returns the outcome to record in place of the readings.
 */
async function settle(db, gap, { readings, ...o }) {
  const where = `Gap ${gap.record.title}: ${gap.field}`
  if (!readings.length) throw new Error(`${where}: readings, when given, are at least one`)
  const read = []
  for (const r of readings) {
    if (r.value === undefined || r.value === null) throw new Error(`${where}: each reading has its value`)
    if (!r.document_id) throw new Error(`${where}: each reading names its Document (document_id)`)
    if (r.dated && !/^\d{4}-\d{2}-\d{2}$/.test(r.dated)) throw new Error(`${where}: a reading is dated YYYY-MM-DD, not "${r.dated}"`)
    await checkQuote(db, r.document_id, r.quote)
    const d = await describeDocument(db, r.document_id, gap.record.entity_id)
    // Undated, a Document is as recent as the day it was fetched.
    read.push({ value: r.value, quote: r.quote, document_id: r.document_id, url: d.url, tier: d.tier, dated: r.dated ?? d.fetched_at.toISOString().slice(0, 10) })
  }
  const ranked = read.sort((a, b) => TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || b.dated.localeCompare(a.dated))
  const [winner] = ranked
  const others = ranked.filter((r) => !same(r.value, winner.value))
  const rival = others.find((r) => r.tier === 'official' && winner.tier === 'official' && daysBetween(r.dated, winner.dated) <= SAME_DATE_DAYS)
  if (rival) {
    return {
      ...o,
      outcome: 'waiting',
      waiting_for: 'answer',
      waiting_on: `Official Documents of about the same date disagree on ${gap.field} of ${gap.record.title}: ${JSON.stringify(winner.value)} ("${winner.quote}", ${winner.url}, ${winner.dated}) or ${JSON.stringify(rival.value)} ("${rival.quote}", ${rival.url}, ${rival.dated})?`,
      superseded: ranked,
    }
  }
  return { ...o, value: winner.value, quote: winner.quote, document_id: winner.document_id, superseded: others.length ? others : null }
}

// One line for the log: how a Gap ended.
const told = (g) =>
  ({
    proposed: () => `proposed ${JSON.stringify(g.value)}`,
    confirmed: () => `confirmed ${JSON.stringify(g.value)}, as the record has it`,
    'not-found': () => `not found in ${g.consulted_ids.length} Document${g.consulted_ids.length === 1 ? '' : 's'}`,
    'no-fit': () => `no fit: ${g.reason}`,
    'not-applicable': () => `not applicable: ${g.reason}`,
    waiting: () => `waiting for ${g.waiting_for}: ${g.waiting_on}`,
  })[g.outcome]()

/**
 * Say how a Gap ended. Saying it again as stored writes nothing; saying
 * something else replaces it, and withdraws its pending Edit (rejected, by
 * `by`). A Gap whose Edit the user approved is refused.
 *
 * proposed: the value proposes an Edit of the record's field (`status` for
 * status, else `update`), carrying the Pass and the Gap (the Edit's checks
 * apply: an icon outside the vocabulary is refused here). A judged value
 * needs no Document. A read value names its Document and the exact wording
 * it was taken from (quote), refused when the Document's text does not hold
 * it; or gives `readings`, what each Document read says, settled by the tier
 * rule (settle). A composed one (a description) names the Documents it is
 * written from (cited_ids), with no quote. A value the record already has is
 * recorded as confirmed, with no Edit.
 * @param {{ gapId: string, by: string, outcome: string, value?: any, confidence?: number,
 *   reason?: string, waiting_for?: 'document'|'answer', waiting_on?: string,
 *   quote?: string, document_id?: string, readings?: { value, quote, document_id, dated? }[],
 *   cited_ids?: string[], consulted_ids?: string[] }} options
 *   by: who proposes the Edit. outcome: proposed (value, confidence) |
 *   not-found (read fields; consulted_ids) | no-fit (judged fields; reason: the
 *   missing vocabulary entry) | not-applicable (reason) | waiting
 *   (waiting_for, waiting_on: what the Document should hold, or the question).
 * @returns {{ gap, edit?: object, warnings: string[] }}  edit: the Edit
 *   proposed; warnings: the Edit's (two siblings that would look the same).
 */
export async function recordGap(db, { gapId, by, ...given }) {
  let o = given
  const gap = await gapById(db, gapId)
  await openPass(db, gap.pass_id)
  const entry = fieldOf(gap.record_table, gap.field)
  if (o.readings) {
    if (entry.kind !== 'read' || entry.composed || o.outcome !== 'proposed') throw new Error(`Gap ${gap.record.title}: ${gap.field}: readings are for a read value proposed from its quotes`)
    o = await settle(db, gap, o)
  }
  await checkOutcome(db, entry, gap, o)
  // The Documents state what the record already says: nothing to propose.
  const proposing = o.outcome === 'proposed' && (gap.field === 'targets' ? newTargets(gap, o.value) : [o.value])
  if (proposing && !proposing.length) o = { ...o, outcome: 'confirmed' }
  else if (o.outcome === 'proposed' && same(gap.record.value, o.value)) o = { ...o, outcome: 'confirmed' }
  // The first-named day gives the Initiative its Administration: with none in
  // office that day, the user is asked (adding Administrations is not the Pass's).
  if (o.outcome === 'proposed' && gap.field === 'first_named_on' && !(await administrationOn(db, gap.record.entity_id, o.value))) {
    o = {
      ...o,
      outcome: 'waiting',
      waiting_for: 'answer',
      waiting_on: `No Administration of the Entity in office on ${o.value}, the first-named day of ${gap.record.title} ("${o.quote}"): add the Administration, or give another day?`,
    }
  }
  const fields = Object.fromEntries(OUTCOME_FIELDS.map((f) => [f, o[f] ?? (ARRAYS.includes(f) ? [] : null)]))
  const unchanged = OUTCOME_FIELDS.every((f) => same(gap[f], fields[f])) && (o.outcome !== 'proposed' || ['pending', 'approved', 'applied'].includes(gap.edit?.state))
  if (unchanged) return { gap, warnings: [] }
  const waiting = await all(db, `SELECT id, state FROM research_edits WHERE gap_id = $1 AND state IN ('pending', 'approved') ORDER BY seq`, [gap.id])
  const approved = waiting.find((e) => e.state === 'approved')
  if (approved) {
    throw new Error(`Gap ${gap.record.title}: ${gap.field} has an approved Edit (${approved.id}): the user decided; apply it or reject it`)
  }
  return inTransaction(db, async () => {
    // Its pending Edits are withdrawn: rejected by the proposer, the new outcome in their place.
    if (waiting.length) await decideEdits(db, { ids: waiting.map((e) => e.id), decision: 'rejected', by })
    await update(db, 'enrichment_gaps', gap.id, {
      ...fields,
      value: fields.value === null ? null : JSON.stringify(fields.value),
      superseded: fields.superseded === null ? null : JSON.stringify(fields.superseded),
      basis: await basisOf(db, entry, gap.record_table, gap.record_id),
      updated_at: new Date(),
    })
    await logToPass(db, gap.pass_id, `gap.${o.outcome}`, `${gap.record.title}: ${gap.field} ${told(fields)}`, { gap_id: gap.id })
    if (o.outcome !== 'proposed') return { gap: await gapById(db, gap.id), warnings: [] }
    const documentIds = (t) => (o.cited_ids?.length ? o.cited_ids : t.document_id ? [t.document_id] : [])
    const base = { target_id: gap.record_id, gap_id: gap.id, confidence: o.confidence }
    // Each target is its own Edit, approved or rejected on its own.
    const edits = await proposeEdits(db, {
      by,
      passId: gap.pass_id,
      edits:
        gap.field === 'targets'
          ? proposing.map((t) => ({ ...base, operation: 'target', payload: { provision_id: t.provision_id, effect: t.effect }, document_ids: documentIds(t) }))
          : [
              {
                ...base,
                // Status has its own operation.
                operation: gap.field === 'status' ? 'status' : 'update',
                payload: { [gap.field]: o.value, ...(await currencyFor(db, gap, o)) },
                document_ids: documentIds(o),
              },
            ],
    })
    const warnings = edits.flatMap((e) => e.warnings)
    return { gap: await gapById(db, gap.id), ...(gap.field === 'targets' ? { edits } : { edit: edits[0] }), warnings }
  })
}

// The targets of a value the Initiative does not have yet, as they are.
const newTargets = (gap, value) => value.filter((t) => !(gap.record.value ?? []).some((r) => r.provision_id === t.provision_id && r.effect === t.effect))

// The currency a cost comes with: `currency` as given (EUR by default), set
// with the cost when the record has another or none.
async function currencyFor(db, gap, o) {
  if (!['planned_cost', 'actual_cost'].includes(gap.field)) return {}
  const { currency } = await one(db, `SELECT currency FROM gov_initiatives WHERE id = $1`, [gap.record_id])
  const given = o.currency ?? currency ?? 'EUR'
  return given === currency ? {} : { currency: given }
}

/**
 * An Edit of a Gap was rejected: the Gap goes back to waiting for the user's
 * answer, so a rejection is never silently lost. Called by decideEdits
 * (../research/edits.mjs) for each rejected Edit that carries a Gap.
 */
export async function gapRejected(db, edit) {
  const gap = await gapById(db, edit.gap_id)
  const value =
    edit.operation === 'target'
      ? `The target ${(await one(db, `SELECT title FROM gov_provisions WHERE id = $1`, [edit.payload.provision_id]))?.title ?? edit.payload.provision_id} (${edit.payload.effect ?? 'removed'})`
      : JSON.stringify(edit.payload[gap.field])
  await update(db, 'enrichment_gaps', gap.id, {
    outcome: 'waiting',
    waiting_for: 'answer',
    waiting_on: `${value} was rejected: what should ${gap.field} of ${gap.record.title} be?`,
    updated_at: new Date(),
  })
  await logToPass(db, gap.pass_id, 'gap.waiting', `${gap.record.title}: ${gap.field} rejected (${value}), waiting for an answer`, {
    gap_id: gap.id,
    edit_id: edit.id,
  })
}

/**
 * The user's answer to a Gap: the right value, which becomes the Gap's Edit
 * with the user as proposer, approved by them. A pending Edit of the Gap is
 * rejected. A read field's answer names the Documents that show it, with no
 * quote: the user vouches for it.
 * @param {{ gapId: string, value: any, by: string, document_ids?: string[] }} options
 *   by: the user. document_ids: required for a read field.
 * @returns {{ gap, edit, warnings: string[] }}  edit: approved, to apply.
 */
export async function answerGap(db, { gapId, value, by, document_ids = [] }) {
  return inTransaction(db, async () => {
    const recorded = await recordGap(db, { gapId, by, outcome: 'proposed', value, confidence: 1, cited_ids: document_ids, answered: true })
    const proposed = recorded.edits ?? (recorded.edit ? [recorded.edit] : [])
    const edits = proposed.length ? await decideEdits(db, { ids: proposed.map((e) => e.id), decision: 'approved', by }) : []
    return { gap: await gapById(db, gapId), ...(recorded.edits ? { edits } : { edit: edits[0] }), warnings: recorded.warnings }
  })
}

// ============================================================================
// Finding and reading
// ============================================================================

/**
 * Everything the reader of one record needs, from the store alone: the
 * record; its Gaps in the Pass; where to look, in order: `documents`, the
 * Documents already linked to it (its sources), then `own_sites`, the hosts
 * its Entity declared its own in its Sweeps, then the web; and `collected`,
 * the Documents the Pass collected for its Gaps so far.
 * @param {{ passId: string, recordId: string }} options
 * @returns {{ record, gaps: object[], documents: object[], own_sites: string[],
 *   collected: object[] }}  documents and collected as describeDocument
 *   (../documents/store.mjs: publisher, own, tier), collected with
 *   `gap_fields`, the fields of the Gaps each was collected for.
 */
export async function recordBrief(db, { passId, recordId }) {
  const gaps = (await passGaps(db, passId)).filter((g) => g.record_id === recordId)
  if (!gaps.length) throw new Error(`Record ${recordId} has no Gap in Pass ${passId}`)
  const table = gaps[0].record_table
  const record = await one(db, `SELECT * FROM ${table} WHERE id = $1`, [recordId])
  const sources = await all(
    db,
    `SELECT l.document_id FROM gov_record_documents l JOIN sou_documents d ON d.id = l.document_id
     WHERE l.${KIND_OF[table]}_id = $1 ORDER BY d.fetched_at DESC NULLS LAST, d.created_at DESC`,
    [recordId]
  )
  const collected = await all(
    db,
    `SELECT l.document_id, array_agg(g.field ORDER BY g.field) AS gap_fields, min(l.created_at) AS first
     FROM enrichment_gap_documents l JOIN enrichment_gaps g ON g.id = l.gap_id
     WHERE g.pass_id = $1 AND g.record_id = $2 GROUP BY l.document_id ORDER BY first`,
    [passId, recordId]
  )
  return {
    record,
    gaps,
    documents: await Promise.all(sources.map((d) => describeDocument(db, d.document_id, record.entity_id))),
    own_sites: await ownSites(db, record.entity_id),
    collected: await Promise.all(
      collected.map(async (c) => ({ ...(await describeDocument(db, c.document_id, record.entity_id)), gap_fields: c.gap_fields }))
    ),
  }
}

/**
 * The Provisions an Initiative of a Pass may target: those of the Pass's
 * Entity under its root, or, with `entity`, another Entity's under the same
 * root (a metro line extended into the next city).
 * @param {{ passId: string, entity?: string }} options  entity: id, slug or name.
 * @returns {{ id, title, slug, status, category, entity }[]}
 */
export async function targetOptions(db, { passId, entity }) {
  const pass = await passById(db, passId)
  const entityId = entity ? (await findEntity(db, entity)).id : pass.entity.id
  return all(
    db,
    `${UNDER} SELECT p.id, p.title, p.slug, p.status, k.key AS category, e.name AS entity
     FROM gov_provisions p JOIN tax_categories k ON k.id = p.category_id JOIN gov_entities e ON e.id = p.entity_id
     WHERE p.entity_id = $1 AND p.category_id IN (SELECT id FROM down) ORDER BY p.title, p.id`,
    [entityId, pass.category.id]
  )
}

// The open Gaps named, all of one Pass. @returns { pass, gaps }
async function gapsOfOnePass(db, gapIds) {
  if (!gapIds?.length) throw new Error('Name the Gaps the Document is collected for (gapIds)')
  const gaps = await Promise.all(gapIds.map((id) => gapById(db, id)))
  const passIds = [...new Set(gaps.map((g) => g.pass_id))]
  if (passIds.length > 1) throw new Error('The Gaps a Document is collected for are of one Pass')
  return { pass: await openPass(db, passIds[0]), gaps }
}

// Link a Document to the Gaps it was collected for, and log it. The same
// Document for the same Gap is linked once, with what was found the first time.
async function collectedFor(db, pass, gaps, { id, change, obtained }) {
  for (const gap of gaps) {
    await db.query(`INSERT INTO enrichment_gap_documents (gap_id, document_id, change) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [gap.id, id, change])
  }
  const document = { ...(await describeDocument(db, id, pass.entity.id)), change }
  const what = [...new Set(gaps.map((g) => `${g.record.title}: ${g.field}`))].join(', ')
  await logToPass(db, pass.id, `document.${change}`, `${document.url} for ${what}: ${change} (${obtained})`, {
    document_id: id,
    url: document.url,
    gap_ids: gaps.map((g) => g.id),
    obtained,
  })
  return document
}

/**
 * Fetch an address as a browser would and store its text as a Document
 * (fetchDocument in ../documents/store.mjs: an unchanged text stores
 * nothing), linked to the Gaps it was collected for. A fetch that fails
 * stores nothing, is logged, and throws saying how the address answered: the
 * page is then supplied (supplyDocument), or the Gap waits for a Document.
 * Refused inside a caller's transaction, whose rollback would lose the
 * failure's log line.
 * @param {{ gapIds: string[], url: string, offline?: boolean }} options
 *   gapIds: open Gaps of one Pass, usually of one record.
 *   offline: fetch nothing; serve the address's last stored Document.
 * @returns the Document without its text: `publisher`, `own`, `tier`,
 *   `obtained`, and `change`: new, changed or unchanged.
 */
export async function collectDocument(db, { gapIds, url, offline = false }) {
  if (inATransaction(db)) throw new Error('Collect a Document outside any transaction: a failed fetch is logged, and a rollback would lose the line')
  const { pass, gaps } = await gapsOfOnePass(db, gapIds)
  let stored
  try {
    stored = await fetchDocument(db, { url, offline })
  } catch (error) {
    if (!offline) await logToPass(db, pass.id, 'document.failed', `${url}: ${error.message}`, { url, gap_ids: gapIds })
    throw error
  }
  return inTransaction(db, () => collectedFor(db, pass, gaps, stored))
}

/**
 * Store a page or file obtained another way (read through the user's
 * browser, or supplied by the user when a site refuses fetching) as the
 * Document of an address, exactly as if it had been fetched, linked to the
 * Gaps it was collected for.
 * @param {{ gapIds: string[], url: string, file: string, bytes: Buffer,
 *   obtained?: 'browser'|'supplied', title?: string }} options
 *   file: its name, whose extension says how to read it (.html, .pdf, else text).
 * @returns the Document, as collectDocument.
 */
export async function supplyDocument(db, { gapIds, url, file, bytes, obtained = 'supplied', title }) {
  const { pass, gaps } = await gapsOfOnePass(db, gapIds)
  return inTransaction(db, async () => collectedFor(db, pass, gaps, await supplyText(db, { url, file, bytes, obtained, title })))
}

// ============================================================================
// Report
// ============================================================================

/**
 * The story of a Pass, from its rows and its log: which Entity and root, who
 * started it, whether it is open or who approved it; its Gaps, as passGaps,
 * and how many have each outcome (`open`: none yet); its Edits; and every
 * line logged, oldest first.
 * @returns {{ pass, counts: { open, proposed, 'not-found', 'no-fit', 'not-applicable', waiting },
 *   gaps: object[], edits: { id, operation, state, gap_id, target_id, payload }[], log: object[] }}
 */
export async function passReport(db, passId) {
  const pass = await passById(db, passId)
  const gaps = await passGaps(db, passId)
  const counts = { open: gaps.filter((g) => !g.outcome).length }
  for (const o of GAP_OUTCOMES) counts[o] = gaps.filter((g) => g.outcome === o).length
  return {
    pass,
    counts,
    gaps,
    edits: await all(
      db,
      `SELECT id, operation, state, gap_id, target_id, payload, confidence, proposed_by FROM research_edits WHERE pass_id = $1 ORDER BY seq`,
      [passId]
    ),
    log: await all(db, `SELECT at, action, message, detail FROM enrichment_pass_log WHERE pass_id = $1 ORDER BY seq`, [passId]),
  }
}

/**
 * What of an Entity has been described: each root Category with its last
 * approved Pass and the Pass open on it now.
 * @param {{ entity: string }} options  entity: id, slug or name.
 */
export async function passCoverage(db, { entity }) {
  const e = await findEntity(db, entity)
  return all(
    db,
    `SELECT jsonb_build_object('id', c.id, 'key', c.key, 'title', c.title) AS category,
            (SELECT jsonb_build_object('id', s.id, 'approved_by', s.approved_by, 'approved_at', s.approved_at)
             FROM enrichment_passes s WHERE s.entity_id = $1 AND s.category_id = c.id AND s.approved_at IS NOT NULL
             ORDER BY s.approved_at DESC LIMIT 1) AS last_approved,
            (SELECT jsonb_build_object('id', s.id, 'started_by', s.started_by, 'created_at', s.created_at)
             FROM enrichment_passes s WHERE s.entity_id = $1 AND s.category_id = c.id AND s.approved_at IS NULL) AS open_pass
     FROM tax_categories c WHERE c.parent_id IS NULL ORDER BY c.order_index`,
    [e.id]
  )
}

// ============================================================================
// Icons
// ============================================================================

/**
 * The icons already used for an Idea or a leaf Category, in any Entity: the
 * precedent a new icon follows, so the same thing looks the same everywhere.
 * Name a Provision to use its own Idea and Category.
 * @param {{ provision?: string, idea?: string, category?: string }} options
 *   provision: id. idea: id. category: id, key or title.
 * @returns {{ by: 'idea'|'category', icon, provisions: { id, title, entity }[] }[]}
 *   one row per distinct icon, most used first; the Provision named is left out.
 */
export async function iconPrecedents(db, { provision, idea, category }) {
  let exclude = null
  if (provision) {
    const p = await one(db, `SELECT id, idea_id, category_id FROM gov_provisions WHERE id = $1`, [provision])
    if (!p) throw new Error(`No Provision ${provision}`)
    ;[exclude, idea, category] = [p.id, idea ?? p.idea_id, category ?? p.category_id]
  }
  if (!idea && !category) throw new Error('Name a Provision, an Idea or a Category')
  const categoryId = category ? (await findCategory(db, category)).id : null
  return all(
    db,
    `SELECT by, icon, jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'entity', e.name) ORDER BY e.name, p.title) AS provisions
     FROM (SELECT 'idea' AS by, * FROM gov_provisions WHERE idea_id = $1
           UNION ALL SELECT 'category', * FROM gov_provisions WHERE category_id = $2) p
     JOIN gov_entities e ON e.id = p.entity_id
     WHERE p.icon IS NOT NULL AND p.id IS DISTINCT FROM $3
     GROUP BY by, icon ORDER BY by DESC, count(*) DESC, icon::text`,
    [idea ?? null, categoryId, exclude]
  )
}

export { KIND_OF }
