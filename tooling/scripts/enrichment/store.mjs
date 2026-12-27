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
import { one, all, update, insert, inTransaction, inATransaction, isoDay, same } from '../db/sql.mjs'
import { findEntity, findCategory, linkSources, markCovered, KIND_OF } from '../inventory/store.mjs'
import {
  checkQuote,
  describeDocument,
  fetchDocument,
  supplyDocument as supplyText,
  ownSites,
  TIERS,
} from '../documents/store.mjs'
import { proposeEdits, decideEdits, pendingEdits, withdrawEdits, onEditRejected, administrationOn, isRelevance, COSTS, RELEVANCE_LEVELS } from '../research/edits.mjs'
import { sameChange } from '../research/changes.mjs'
import { sameTitle } from '../research/artifacts.mjs'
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

// Append a line to a Pass's log.
const logToPass = (db, passId, action, message, detail = {}) =>
  insert(db, 'enrichment_pass_log', { pass_id: passId, action, message, detail })

// The ids of a root Category and every Category beneath it.
const UNDER = `WITH RECURSIVE down AS (SELECT id FROM tax_categories WHERE id = $2
                                     UNION ALL SELECT t.id FROM tax_categories t JOIN down ON t.parent_id = down.id)`

// An Initiative's targets, the field `targets` (fields.mjs): [{ provision_id,
// effect }], or null when it has none. `i` is the Initiative's alias.
const TARGETS = `(SELECT jsonb_agg(jsonb_build_object('provision_id', t.provision_id, 'effect', t.effect) ORDER BY t.provision_id)
                  FROM gov_initiative_provisions t WHERE t.initiative_id = i.id)`

// A record's Figures, the field `figures`, in display order: `where` picks
// them (f is their alias).
const figuresJson = (where) => `(SELECT coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'label', f.label, 'value', f.value, 'unit', f.unit,
                                         'standing', f.standing, 'day', f.day) ORDER BY f.position, f.label, f.standing, f.day), '[]')
                  FROM gov_figures f WHERE ${where})`

// A record's Changes, the field `changes`, oldest first: `kind` is the
// record's, `id` the expression that gives its id.
const changesJson = (kind, id) => `(SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'date', c.date, 'type', c.type, 'seen', c.seen,
                                         'description', c.description, 'field', c.field, 'old_value', c.old_value, 'new_value', c.new_value,
                                         'initiative_id', c.initiative_id) ORDER BY c.date, c.created_at), '[]')
                  FROM gov_changes c WHERE c.target_type = '${kind}' AND c.target_id = ${id})`

// A record's Artifacts, the field `artifacts`, by title: `kind` is the
// record's, `id` the expression that gives its id.
const artifactsJson = (kind, id) => `(SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'description', a.description, 'type', a.type,
                                         'content', a.content, 'as_of', a.as_of, 'note', a.note) ORDER BY a.title), '[]')
                  FROM kno_artifacts a JOIN gov_record_artifacts l ON l.artifact_id = a.id WHERE l.${kind}_id = ${id})`

// The records of an Entity of one kind under a root: what a Pass covers. Only
// records that exist, so only what the Inventory accepted. An Initiative
// comes with its `targets`, and every record with its `artifacts`.
const recordsUnder = (db, table, entityId, rootId) =>
  all(
    db,
    `${UNDER} SELECT i.*${table === 'gov_initiatives' ? `, ${TARGETS} AS targets` : ''}, ${artifactsJson(KIND_OF[table], 'i.id')} AS artifacts FROM ${table} i
     WHERE entity_id = $1 AND category_id IN (SELECT id FROM down) ORDER BY title, id`,
    [entityId, rootId]
  )

// What a field's outcomes on a record rest on now: for a judged field, its
// vocabulary as it stands, or the version of its rubric; for a read field, its
// status and the Documents it could be read in: the record's sources and those consulted or collected
// for its Gap (`gap.id`, when there is one), each as its address's latest
// snapshot. A Gap closed on another basis is looked at again: a "not found"
// when a Document has been added to the record since, or one consulted has
// changed (a new snapshot of its address), a "not applicable" when the
// status has moved. An open-ended field rests on the record's relevance too.
const vocabularies = new Map()
async function basisOf(db, entry, { record_table: table, record_id: recordId, id: gapId = null }) {
  if (entry.rubricVersion) return { rubric: entry.rubricVersion }
  if (entry.vocabulary) {
    if (!vocabularies.has(entry.vocabulary)) {
      const hash = createHash('sha256').update(readFileSync(ROOT + entry.vocabulary)).digest('hex').slice(0, 16)
      vocabularies.set(entry.vocabulary, { vocabulary: hash })
    }
    return vocabularies.get(entry.vocabulary)
  }
  const { documents, status, relevance } = await one(
    db,
    `WITH looked AS (SELECT document_id FROM gov_record_documents WHERE ${KIND_OF[table]}_id = $1
                     UNION SELECT unnest(consulted_ids) FROM enrichment_gaps WHERE id = $2::uuid
                     UNION SELECT document_id FROM enrichment_gap_documents WHERE gap_id = $2::uuid)
     SELECT (SELECT coalesce(string_agg(latest.id::text, ',' ORDER BY latest.id), '')
             FROM (SELECT DISTINCT d.url FROM sou_documents d JOIN looked l ON l.document_id = d.id) a
             CROSS JOIN LATERAL (SELECT id FROM sou_documents WHERE url = a.url AND content_hash IS NOT NULL
                                 ORDER BY fetched_at DESC, created_at DESC LIMIT 1) latest) AS documents,
            r.status, r.relevance FROM ${table} r WHERE r.id = $1`,
    [recordId, gapId]
  )
  return { documents: createHash('sha256').update(documents).digest('hex').slice(0, 16), status, ...(entry.openEnded && { relevance }) }
}

const filled = (v) => v !== null && v !== undefined && !(typeof v === 'string' && !v.trim())

// The Gap an approved Pass last had on a record's field, if any.
const lastGap = (db, entry, table, record) =>
  one(
    db,
    `SELECT g.id, g.outcome, g.basis FROM enrichment_gaps g JOIN enrichment_passes p ON p.id = g.pass_id
     WHERE g.record_table = $1 AND g.record_id = $2 AND g.field = $3 AND p.approved_at IS NOT NULL
     ORDER BY p.approved_at DESC LIMIT 1`,
    [table, record.id, entry.field]
  )

// Whether a value is to judge again: judged under another version of its
// field's rubric. One no Pass has judged (set by an Edit of the user's own)
// counts as judged under the first; one whose last Gap was left without a level is still to judge.
async function needsJudging(db, entry, table, record) {
  const last = await lastGap(db, entry, table, record)
  if (!last) return entry.rubricVersion !== 1
  return !(['proposed', 'confirmed'].includes(last.outcome) && same(last.basis, { rubric: entry.rubricVersion }))
}

// Whether a record's field needs a Gap in a new Pass: empty, or filled and out
// of date (for one with a rubric, judged under another version of it); and not
// settled by an earlier Pass's Gap (not found, no fit, not applicable) on the
// same basis. An empty field rechecked while out of date
// (fields.mjs, recheckEmpty: a status) is never settled. An open-ended field
// is settled by what was found too, on the same terms; one left not applicable
// is left alone for as long as it does not apply, and one out of date (a series
// behind the years) is never settled.
async function needsGap(db, entry, table, record) {
  if (entry.rubricVersion) return !filled(record[entry.field]) || needsJudging(db, entry, table, record)
  const outOfDate = !!entry.outOfDate?.(record)
  if (!entry.openEnded && filled(record[entry.field])) return outOfDate
  if (entry.recheckEmpty && outOfDate) return true
  const last = await lastGap(db, entry, table, record)
  if (entry.openEnded && last?.outcome === 'not-applicable' && entry.notApplicable(record)) return false
  if (entry.openEnded && outOfDate && !entry.notApplicable(record)) return true
  const settled = entry.openEnded ? [...SETTLED, 'proposed', 'confirmed'] : SETTLED
  return !(last && settled.includes(last.outcome) && same(last.basis, await basisOf(db, entry, { record_table: table, record_id: record.id, id: last.id })))
}

// The outcomes a later Pass leaves alone while their basis holds.
const SETTLED = ['not-found', 'no-fit', 'not-applicable']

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
        [pass.id, table, record.id, entry.field, notApplicable ? 'not-applicable' : null, notApplicable, notApplicable ? await basisOf(db, entry, { record_table: table, record_id: record.id }) : null]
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
 * Close a Pass: the user has decided on what it proposed. Refused while a Gap
 * has no outcome, or an Edit of the Pass is pending, or approved and not
 * applied. An approved Pass takes no more work. Sets the check day of each
 * record all of whose Gaps in it were settled, none left waiting, and the day
 * its Entity and root were last described.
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
    // repeated Pass with nothing new reopens nothing. A level rests on the
    // rubric it was judged by, which may have changed since: it is left. So is
    // the relevance an open-ended field did not apply at: one judged in this
    // Pass opens the Gap in the next.
    for (const gap of await all(db, `SELECT id, record_table, record_id, field, outcome, basis FROM enrichment_gaps WHERE pass_id = $1`, [passId])) {
      const entry = fieldOf(gap.record_table, gap.field)
      if (entry.rubricVersion) continue
      const basis = await basisOf(db, entry, gap)
      if (entry.openEnded && gap.outcome === 'not-applicable') basis.relevance = gap.basis.relevance
      await db.query(`UPDATE enrichment_gaps SET basis = $2 WHERE id = $1`, [gap.id, basis])
    }
    // The check day: Pint looked at every field it set out to fill. Evidence,
    // not a claim, so no Edit (docs/adr/0001).
    for (const table of Object.values(TABLE_OF)) {
      await db.query(
        `UPDATE ${table} SET checked_on = current_date
         WHERE id IN (SELECT record_id FROM enrichment_gaps WHERE pass_id = $1 AND record_table = $2
                      GROUP BY record_id HAVING bool_and(outcome <> 'waiting'))`,
        [passId, table]
      )
    }
    // The database's clock, as created_at's: a later Sweep or Pass is compared with it.
    await db.query(`UPDATE enrichment_passes SET approved_by = $2, approved_at = now() WHERE id = $1`, [passId, by])
    await markCovered(db, pass, 'described_on')
    await logToPass(db, passId, 'pass.approved', `Approved by ${by}`)
    return passById(db, passId)
  })
}

// ============================================================================
// Gaps
// ============================================================================

export const GAP_OUTCOMES = ['proposed', 'confirmed', 'not-found', 'no-fit', 'not-applicable', 'waiting']
// confirmed is the store's: a value proposed that the record already has (a
// level judged again and left as it is, too).
const RECORDED = GAP_OUTCOMES.filter((o) => o !== 'confirmed')
const GAP_WAITING_FOR = ['document', 'answer']

// A Gap with its record (id, title, slug, Category, the field's current
// value) and its latest Edit.
const GAP = `
  SELECT g.id, g.pass_id, g.record_table, g.record_id, g.field, g.outcome, g.reason, g.waiting_for, g.waiting_on,
         g.value, g.quote, g.document_id, g.consulted_ids, g.cited_ids, g.superseded, g.basis, g.created_at, g.updated_at,
         jsonb_build_object('id', r.id, 'title', r.title, 'slug', r.slug, 'entity_id', r.entity_id, 'value', r.j -> g.field,
                            'category', jsonb_build_object('id', k.id, 'key', k.key, 'title', k.title)) AS record,
         (SELECT jsonb_build_object('id', e.id, 'state', e.state, 'payload', e.payload, 'confidence', e.confidence, 'dated', e.dated,
                                    'proposed_by', e.proposed_by)
          FROM research_edits e WHERE e.gap_id = g.id ORDER BY e.seq DESC LIMIT 1) AS edit
  FROM enrichment_gaps g
  JOIN LATERAL (SELECT p.id, p.title, p.slug, p.entity_id, p.category_id, to_jsonb(p) || jsonb_build_object('figures', ${figuresJson('f.provision_id = p.id')}, 'changes', ${changesJson('provision', 'p.id')},
                         'artifacts', ${artifactsJson('provision', 'p.id')}) AS j FROM gov_provisions p
                WHERE p.id = g.record_id AND g.record_table = 'gov_provisions'
                UNION ALL
                SELECT i.id, i.title, i.slug, i.entity_id, i.category_id, to_jsonb(i) || jsonb_build_object('targets', ${TARGETS}, 'figures', ${figuresJson('f.initiative_id = i.id')}, 'changes', ${changesJson('initiative', 'i.id')},
                         'artifacts', ${artifactsJson('initiative', 'i.id')}) FROM gov_initiatives i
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

// The Figure of a record an entry of `figures` is about: same label, standing and day.
const sameFigure = (has, f) => has.find((r) => r.label === f.label && r.standing === f.standing && r.day === (f.day ?? null))

// The fields that are not a column but rows of their own: the record's `value`
// is the rows it `has`, and each entry of the Gap's value is its own Edit.
//   needs: what each entry gives, next to its Document and quote.
//   built: each entry is built from several Documents (document_ids), with no
//     quote, rather than read in one.
//   known: whether the record has the entry already.
//   operation, payload: the Edit that writes it.
//   told: a rejected Edit's payload in words; `has` as the record is now.
const ROW_FIELDS = {
  targets: {
    needs: ['provision_id', 'effect'],
    known: (has, t) => has.some((r) => r.provision_id === t.provision_id && r.effect === t.effect),
    operation: 'target',
    payload: (_, { provision_id, effect }) => ({ provision_id, effect }),
    told: async (db, _, { provision_id, effect }) =>
      `The target ${(await one(db, `SELECT title FROM gov_provisions WHERE id = $1`, [provision_id]))?.title ?? provision_id} (${effect ?? 'removed'})`,
  },
  // A number that differs for a label, standing and day the record has corrects that Figure.
  figures: {
    needs: ['label', 'value', 'unit', 'standing'],
    known: (has, f) => has.some((r) => r === sameFigure(has, f) && r.value === f.value && r.unit === f.unit),
    operation: 'figure',
    payload: (has, { document_id: _, ...f }) => {
      const existing = sameFigure(has, f)
      if (!existing) return f
      const changed = ['value', 'unit'].filter((k) => existing[k] !== f[k])
      return { figure_id: existing.id, ...Object.fromEntries(changed.map((k) => [k, f[k]])), quote: f.quote }
    },
    told: async (_, has, payload) => {
      const f = { ...has.find((r) => r.id === payload.figure_id), ...payload }
      return `The Figure ${f.label} ${f.value ?? '(removed)'} ${f.unit}`
    },
  },
  // A Change the record has is left as it is, unless Pint had only seen it and
  // a Document says which day it happened.
  changes: {
    needs: ['kind', 'date'],
    // A Change is found by its change_id, given when its day moved, or by what
    // it says; `all`: every Change given with it. One seen gets its day, and
    // one planned becomes actual.
    known: (has, c, all) => {
      const existing = has.find((r) => r.id === c.change_id) ?? sameChange(has, c, [...has, ...all])
      const happened = existing?.type === 'planned' && (c.type ?? 'actual') === 'actual'
      return !!existing && !(existing.seen && !c.seen) && !happened && !(c.change_id && existing.date !== c.date)
    },
    operation: 'change',
    payload: (has, { document_id: _, ...c }, all) => {
      if (c.change_id) return { type: 'actual', seen: false, ...c }
      const existing = sameChange(has, c, [...has, ...all])
      return existing ? { change_id: existing.id, date: c.date, type: c.type ?? 'actual', seen: false, quote: c.quote } : c
    },
    told: async (_, has, payload) => {
      const c = { ...has.find((r) => r.id === payload.change_id), ...payload }
      return `The Change of ${c.date}, ${c.description ?? `${c.field} from ${c.old_value} to ${c.new_value}`},`
    },
  },
  // Another table under a title the record has replaces the content of that Artifact.
  artifacts: {
    needs: ['title', 'type', 'content', 'as_of', 'note'],
    built: true,
    known: (has, a) => has.some((r) => sameTitle(r.title, a.title) && r.type === a.type && same(r.content, a.content)),
    operation: 'artifact',
    payload: (has, { document_ids: _, title, ...a }) => {
      const existing = has.find((r) => sameTitle(r.title, title))
      return existing ? { artifact_id: existing.id, ...a } : { title, ...a }
    },
    told: async (_, has, { artifact_id, title }) => `The Artifact "${title ?? has.find((r) => r.id === artifact_id)?.title ?? artifact_id}"`,
  },
}

// What an outcome must say for itself.
async function checkOutcome(db, entry, gap, o) {
  const where = `Gap ${gap.record.title}: ${gap.field}`
  if (!RECORDED.includes(o.outcome)) throw new Error(`${where}: outcome "${o.outcome}" is not one of ${RECORDED.join(', ')}`)
  if (entry.rubricVersion && !['proposed', 'waiting'].includes(o.outcome)) throw new Error(`${where} always has a level: it is proposed, or waits for an answer`)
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
    const rows = ROW_FIELDS[gap.field]
    if (rows) {
      // Each row is read on its own, in its own Document. The user may answer
      // that an open-ended field has no more.
      if (!Array.isArray(o.value) || (!o.value.length && !(o.answered && entry.openEnded))) {
        throw new Error(`${where}: the ${gap.field} found, [{ ${rows.needs.join(', ')}, ${rows.built ? 'document_ids' : 'document_id, quote'} }]`)
      }
      for (const t of o.value) {
        if (rows.needs.some((f) => t[f] === undefined || t[f] === null)) throw new Error(`${where}: each has its ${rows.needs.join(', ')}`)
        if (o.answered) continue
        if (rows.built) {
          if (!t.document_ids?.length) throw new Error(`${where}: each names the Documents it is built from (document_ids)`)
          continue
        }
        if (!t.document_id) throw new Error(`${where}: each names its Document (document_id)`)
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

/** A value as a log or a report says it: a whole table is cut short. */
export const inShort = (value) => {
  const text = JSON.stringify(value)
  return text.length > 1000 ? `${text.slice(0, 1000)}...` : text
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
  const dated = readings.find((r) => r.document_id === winner.document_id && same(r.value, winner.value)).dated
  return { ...o, value: winner.value, quote: winner.quote, document_id: winner.document_id, dated, superseded: others.length ? others : null }
}

// One line for the log: how a Gap ended.
const told = (g) =>
  ({
    proposed: () => `proposed ${inShort(g.value)}`,
    confirmed: () => `confirmed ${inShort(g.value)}, as the record has it`,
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
 * needs no Document (a relevance is proposed with its whole set, by
 * recordRelevance, and refused here). A read value names its Document and the exact wording
 * it was taken from (quote), refused when the Document's text does not hold
 * it; or gives `readings`, what each Document read says, settled by the tier
 * rule (settle). A composed one (a description) names the Documents it is
 * written from (cited_ids), with no quote. A value the record already has is
 * recorded as confirmed, with no Edit, and its Documents become sources of
 * the record at once.
 * @param {{ gapId: string, by: string, outcome: string, value?: any, confidence?: number,
 *   reason?: string, waiting_for?: 'document'|'answer', waiting_on?: string,
 *   quote?: string, document_id?: string, dated?: string, readings?: { value, quote, document_id, dated? }[],
 *   cited_ids?: string[], consulted_ids?: string[] }} options
 *   dated: the day the value's Document bears (YYYY-MM-DD), when it bears
 *   one: it dates the Change a replaced value leaves (../research/edits.mjs).
 *   by: who proposes the Edit. outcome: proposed (value, confidence) |
 *   not-found (read fields; consulted_ids) | no-fit (judged fields with a
 *   vocabulary; reason: its missing entry) | not-applicable (reason) | waiting
 *   (waiting_for, waiting_on: what the Document should hold, or the question).
 * @returns {{ gap, edits: object[], warnings: string[] }}  edits: the Edits
 *   proposed, none unless proposed (one per target, Figure, Change or Artifact new to the
 *   record, else one); warnings: theirs (two siblings that would look the same).
 */
export function recordGap(db, { gapId, by, answered: _, ...given }) {
  return recordOutcome(db, { gapId, by, ...given })
}

// Record a Gap's outcome; `answered`: the user's answer (answerGap), whose
// read values need no quote. Only answerGap says so. `ranked`: a level given
// with its whole set, or moved on the ranked list; only the relevance
// functions say so.
async function recordOutcome(db, { gapId, by, ...given }, { answered = false, ranked = false } = {}) {
  let o = { ...given, answered }
  const gap = await gapById(db, gapId)
  await openPass(db, gap.pass_id)
  const entry = fieldOf(gap.record_table, gap.field)
  if (gap.field === 'relevance' && o.outcome === 'proposed' && !answered && !ranked) {
    throw new Error(`Gap ${gap.record.title}: relevance is judged over the whole root together (relevance record), not one Gap at a time`)
  }
  if (o.readings) {
    if (entry.kind !== 'read' || entry.composed || o.outcome !== 'proposed') throw new Error(`Gap ${gap.record.title}: ${gap.field}: readings are for a read value proposed from its quotes`)
    o = await settle(db, gap, o)
  }
  await checkOutcome(db, entry, gap, o)
  // What the value adds to the record: each a separate Edit. None, and the
  // Documents state what the record already says: confirmed.
  const proposing = o.outcome === 'proposed' ? newEntries(gap, o.value) : []
  if (o.outcome === 'proposed' && !proposing.length) o = { ...o, outcome: 'confirmed' }
  // The first-named day gives the Initiative its Administration: with none in
  // office that day, the user is asked (adding Administrations is not the Pass's).
  // An answered day waits the same: the Administration comes first.
  if (o.outcome === 'proposed' && gap.field === 'first_named_on' && !(await administrationOn(db, gap.record.entity_id, o.value))) {
    const { name } = await one(db, `SELECT name FROM gov_entities WHERE id = $1`, [gap.record.entity_id])
    const read = o.quote ? `, read in "${o.quote}"` : ', as answered'
    o = {
      ...o,
      outcome: 'waiting',
      waiting_for: 'answer',
      waiting_on: `No Administration of ${name} in office on ${o.value}, the first-named day of ${gap.record.title}${read}: add the Administration, then answer again; or give another day?`,
    }
  }
  const fields = Object.fromEntries(OUTCOME_FIELDS.map((f) => [f, o[f] ?? (ARRAYS.includes(f) ? [] : null)]))
  // A level said again under a new version of the rubric is judged anew.
  const rejudged = entry.rubricVersion && gap.basis && !same(gap.basis, await basisOf(db, entry, gap))
  // The day of the Document is kept on the Edit alone: given anew, it is a new Edit until applied.
  const standing = gap.edit?.state === 'applied' || (['pending', 'approved'].includes(gap.edit?.state) && same(gap.edit.dated, o.dated))
  const unchanged = !rejudged && OUTCOME_FIELDS.every((f) => same(gap[f], fields[f])) && (o.outcome !== 'proposed' || standing)
  if (unchanged) return { gap, edits: [], warnings: [] }
  const waiting = await all(db, `SELECT id, state FROM research_edits WHERE gap_id = $1 AND state IN ('pending', 'approved') ORDER BY seq`, [gap.id])
  const approved = waiting.find((e) => e.state === 'approved')
  if (approved) {
    throw new Error(`Gap ${gap.record.title}: ${gap.field} has an approved Edit (${approved.id}): the user decided; apply it or reject it`)
  }
  return inTransaction(db, async () => {
    // Its pending Edits are withdrawn by the proposer, the new outcome in their place.
    if (waiting.length) await withdrawEdits(db, { ids: waiting.map((e) => e.id), by })
    await update(db, 'enrichment_gaps', gap.id, {
      ...fields,
      value: fields.value === null ? null : JSON.stringify(fields.value),
      superseded: fields.superseded === null ? null : JSON.stringify(fields.superseded),
      updated_at: new Date(),
    })
    // Taken again when the Pass is approved, as the Pass leaves the record.
    await db.query(`UPDATE enrichment_gaps SET basis = $2 WHERE id = $1`, [gap.id, await basisOf(db, entry, gap)])
    await logToPass(db, gap.pass_id, `gap.${o.outcome}`, `${gap.record.title}: ${gap.field} ${told(fields)}`, { gap_id: gap.id })
    // Confirmed, the value has no Edit to make its Documents sources of the
    // record: they are linked here (Documents and their links are evidence,
    // written directly: docs/adr/0001-prod-is-the-source-of-truth.md).
    if (o.outcome === 'confirmed') {
      const shown = ROW_FIELDS[gap.field] ? o.value.flatMap((t) => documentsOf(o, t)) : documentsOf(o, o)
      await linkSources(db, KIND_OF[gap.record_table], gap.record_id, [...new Set(shown)])
    }
    if (o.outcome !== 'proposed') return { gap: await gapById(db, gap.id), edits: [], warnings: [] }
    const edits = await proposeEdits(db, { by, passId: gap.pass_id, edits: await Promise.all(proposing.map((v) => editOf(db, gap, o, v))) })
    return { gap: await gapById(db, gap.id), edits, warnings: edits.flatMap((e) => e.warnings) }
  })
}

// What a value proposes for the record, as the entries its Edits carry: each
// row the record does not have yet, one Edit each (approved or rejected on its
// own: ROW_FIELDS); for any other field the value itself, unless the
// record already has it.
const newEntries = (gap, value) =>
  ROW_FIELDS[gap.field]
    ? value.filter((t) => !ROW_FIELDS[gap.field].known(gap.record.value ?? [], t, value))
    : same(gap.record.value, value)
      ? []
      : [value]

// The Edit proposing one entry of a Gap's value (newEntries), with the
// Documents that show it: the cited ones, else the entry's own.
async function editOf(db, gap, o, entry) {
  const base = { target_id: gap.record_id, gap_id: gap.id, confidence: o.confidence, dated: o.dated }
  const rows = ROW_FIELDS[gap.field]
  if (rows) return { ...base, operation: rows.operation, payload: rows.payload(gap.record.value ?? [], entry, o.value), document_ids: documentsOf(o, entry) }
  // Status has its own operation.
  const operation = gap.field === 'status' ? 'status' : 'update'
  return { ...base, operation, payload: { [gap.field]: entry, ...(await currencyFor(db, gap, o)) }, document_ids: documentsOf(o, o) }
}

// The Documents behind an outcome's value: the one its quote is in (`read`:
// the outcome, or a row of it) or those a row is built from, then the cited ones (a description, an answer).
const documentsOf = (o, read) => [...new Set([...(read.document_id ? [read.document_id] : []), ...(read.document_ids ?? []), ...(o.cited_ids ?? [])])]

// The currency a cost comes with: `currency` as given (EUR by default), set
// with the cost when the record has another or none.
async function currencyFor(db, gap, o) {
  if (!COSTS.includes(gap.field)) return {}
  const { currency } = await one(db, `SELECT currency FROM gov_initiatives WHERE id = $1`, [gap.record_id])
  const given = o.currency ?? currency ?? 'EUR'
  return given === currency ? {} : { currency: given }
}

/**
 * An Edit of a Gap was rejected: the Gap goes back to waiting for the user's
 * answer, so a rejection is never silently lost. Called by decideEdits
 * (../research/edits.mjs) for each rejected Edit, once this module is loaded.
 */
async function gapRejected(db, edit) {
  if (!edit.gap_id) return
  const gap = await gapById(db, edit.gap_id)
  const rows = ROW_FIELDS[gap.field]
  const value = rows ? await rows.told(db, gap.record.value ?? [], edit.payload) : JSON.stringify(edit.payload[gap.field])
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
 * quote: the user vouches for it. A Figure or a Change keeps its quote, which
 * its Edit always has; an Artifact is built from the Documents named. For an open-ended field [] says there is nothing to add: the Gap
 * is settled (confirmed). A first-named day no Administration of
 * the Entity covers proposes nothing: the Gap waits, asking for the
 * Administration (outcome waiting, the question in waiting_on).
 * @param {{ gapId: string, value: any, by: string, document_ids?: string[], dated?: string }} options
 *   by: the user. document_ids: required for a read field. dated: the day the
 *   Document bears, as in recordGap.
 * @returns {{ gap, edits: object[], warnings: string[] }}  edits: approved, to
 *   apply; none when the Gap is left waiting or confirmed (gap.outcome).
 */
export async function answerGap(db, { gapId, value, by, document_ids = [], dated }) {
  return inTransaction(db, async () => {
    const recorded = await recordOutcome(db, { gapId, by, outcome: 'proposed', value, confidence: 1, cited_ids: document_ids, dated }, { answered: true })
    const edits = recorded.edits.length ? await decideEdits(db, { ids: recorded.edits.map((e) => e.id), decision: 'approved', by }) : []
    return { gap: await gapById(db, gapId), edits, warnings: recorded.warnings }
  })
}

onEditRejected(gapRejected)

// ============================================================================
// Relevance
// ============================================================================

// Every record of a Pass's Entity and root, with its relevance Gap in the
// Pass, if any, and its level as the Pass would leave it.
async function rankedRecords(db, pass, gaps) {
  const relevanceGaps = new Map(gaps.filter((g) => g.field === 'relevance').map((g) => [g.record_id, g]))
  const records = []
  for (const table of Object.values(TABLE_OF)) {
    for (const row of await recordsUnder(db, table, pass.entity.id, pass.category.id)) {
      const gap = relevanceGaps.get(row.id)
      records.push({ kind: KIND_OF[table], row, gap, level: gap?.outcome === 'proposed' ? gap.value : row.relevance })
    }
  }
  return records
}

// Relevance rests on what the read fields say: refused while one has no outcome.
function refuseUnread(passId, gaps) {
  const unread = gaps.filter((g) => !g.outcome && fieldOf(g.record_table, g.field).kind === 'read').length
  if (unread) throw new Error(`Pass ${passId} has ${unread} read Gap${unread === 1 ? '' : 's'} with no outcome: relevance is judged once they are settled`)
}

/**
 * What the judge of relevance reads: every record of the Pass's Entity under
 * its root whose relevance is to judge, together, so the levels are
 * consistent with each other. Each is as the Pass would leave it: a value
 * proposed and not applied yet counts. Refused while a read Gap has no
 * outcome, since a level rests on what those say.
 * @returns {{ pass,
 *   to_judge: object[]  one per open relevance Gap: gap_id, id, kind, title,
 *     tagline, description, category (key), status, its days and costs, its
 *     `parent` (title), `children` (titles), `targets` ({ title, effect }),
 *     `documents` (how many it is found in) and `level`, the one it has now, if any;
 *   standing: { id, kind, title, tagline, level }[]  the others that have a
 *     level: judged before, or in this Pass already }}
 */
export async function relevanceSet(db, passId) {
  const pass = await passById(db, passId)
  const gaps = await passGaps(db, passId)
  refuseUnread(passId, gaps)

  const records = await rankedRecords(db, pass, gaps)
  const toJudge = records.filter((r) => r.gap && !r.gap.outcome)
  const proposed = new Map()
  for (const g of gaps.filter((g) => g.outcome === 'proposed')) proposed.set(g.record_id, { ...proposed.get(g.record_id), [g.field]: g.value })

  const ids = toJudge.map((r) => r.row.id)
  const family = await all(db, `SELECT id, title, parent_id FROM gov_provisions WHERE entity_id = $1 ORDER BY title, id`, [pass.entity.id])
  const documents = await all(
    db,
    `SELECT record_id, count(DISTINCT document_id)::int AS n
     FROM (SELECT coalesce(provision_id, initiative_id) AS record_id, document_id FROM gov_record_documents
           UNION ALL SELECT g.record_id, d.document_id FROM enrichment_gap_documents d JOIN enrichment_gaps g ON g.id = d.gap_id WHERE g.pass_id = $2) l
     WHERE record_id = ANY($1::uuid[]) GROUP BY record_id`,
    [ids, passId]
  )
  // An Initiative's targets, those proposed over those it has: any Entity's Provisions.
  const targetsOf = ({ row }) => [...new Map([...(row.targets ?? []), ...(proposed.get(row.id)?.targets ?? [])].map((t) => [t.provision_id, t.effect]))]
  const targeted = await all(db, `SELECT id, title FROM gov_provisions WHERE id = ANY($1::uuid[])`, [toJudge.flatMap((r) => targetsOf(r).map(([id]) => id))])
  const titleOf = new Map([...family, ...targeted].map((p) => [p.id, p.title]))
  const categories = new Map((await all(db, `SELECT id, key FROM tax_categories`)).map((c) => [c.id, c.key]))

  const described = (r) => {
    const { targets: _, ...values } = proposed.get(r.row.id) ?? {}
    const row = { ...r.row, ...values }
    const days = r.kind === 'provision' ? ['starts_on', 'ends_on'] : ['first_named_on', 'started_on', 'target_on', 'ended_on']
    return {
      gap_id: r.gap.id,
      id: row.id,
      kind: r.kind,
      title: row.title,
      tagline: row.tagline,
      description: row.description,
      category: categories.get(row.category_id),
      status: row.status,
      ...Object.fromEntries(days.map((f) => [f, isoDay(row[f]) ?? null])),
      ...(r.kind === 'provision'
        ? { parent: titleOf.get(row.parent_id) ?? null, children: family.filter((p) => p.parent_id === row.id).map((p) => p.title) }
        : {
            // pg reads a bigint (a cost) as a string.
            ...Object.fromEntries(COSTS.map((f) => [f, row[f] === null ? null : Number(row[f])])),
            currency: row.currency,
            targets: targetsOf(r).map(([id, effect]) => ({ title: titleOf.get(id), effect })),
          }),
      documents: documents.find((d) => d.record_id === row.id)?.n ?? 0,
      level: r.level,
    }
  }
  return {
    pass,
    to_judge: toJudge.map(described),
    standing: records
      .filter((r) => !toJudge.includes(r) && r.level !== null)
      .map(({ kind, row, level }) => ({ id: row.id, kind, title: row.title, tagline: row.tagline, level })),
  }
}

/**
 * Record the levels of a root judged together, all or none: each proposes its
 * record's relevance Edit, or stands when the record has it already
 * (confirmed). Refused while a read Gap has no outcome, and unless every open
 * relevance Gap of the Pass is given a level; one recorded before may be given again, and is replaced.
 * @param {{ passId: string, by: string, levels: { gap_id: string, level: number, confidence: number, reason?: string }[] }} options
 *   reason: one line saying why, shown at approval.
 * @returns the Gaps recorded, in the order given.
 */
export async function recordRelevance(db, { passId, by, levels }) {
  await openPass(db, passId)
  const every = await passGaps(db, passId)
  refuseUnread(passId, every)
  const gaps = every.filter((g) => g.field === 'relevance')
  const given = new Set(levels.map((l) => l.gap_id))
  for (const id of given) if (!gaps.some((g) => g.id === id)) throw new Error(`${id} is not a relevance Gap of Pass ${passId}`)
  const missing = gaps.filter((g) => !g.outcome && !given.has(g.id))
  if (missing.length) throw new Error(`Relevance is judged over the whole set: give every open relevance Gap a level (missing ${missing.map((g) => g.record.title).join(', ')})`)
  return inTransaction(db, async () => {
    const recorded = []
    for (const { gap_id, level, confidence, reason } of levels) {
      recorded.push((await recordOutcome(db, { gapId: gap_id, by, outcome: 'proposed', value: level, confidence, reason }, { ranked: true })).gap)
    }
    return recorded
  })
}

/**
 * Move a record to another level of the ranked list before it is approved:
 * its pending Edit is replaced by the user's, pending like the rest of the
 * list. Moved to the level the record already has, it stands, with no Edit.
 * @param {{ passId: string, recordId: string, level: number, by: string }} options  by: the user.
 * @returns as recordGap.
 */
export async function moveRelevance(db, { passId, recordId, level, by }) {
  const gap = (await passGaps(db, passId)).find((g) => g.record_id === recordId && g.field === 'relevance')
  if (!gap) throw new Error(`Record ${recordId} has no relevance Gap in Pass ${passId}: it was judged before, and is changed by an Edit of its own (pnpm research edits propose)`)
  if (!gap.outcome) throw new Error(`${gap.record.title} is not judged yet: it is moved once its set is recorded (relevance record)`)
  return recordOutcome(db, { gapId: gap.id, by, outcome: 'proposed', value: level, confidence: 1, reason: `Moved by ${by}` }, { ranked: true })
}

/**
 * Approve the ranked list: every pending relevance Edit of the Pass.
 * @param {{ passId: string, by: string }} options  by: the user.
 * @returns the Edits approved, to apply.
 */
export async function approveRelevance(db, { passId, by }) {
  const pending = (await pendingEdits(db, { passId })).filter(isRelevance)
  return decideEdits(db, { ids: pending.map((e) => e.id), decision: 'approved', by })
}

/**
 * The ranked list the user approves: the records of the Pass's root by level,
 * highest first, then by title, as citizens' lists are ordered. Those judged
 * before are in it too, so a level is checked against its neighbours.
 * @param pass, gaps  the Pass and its Gaps, as passReport gives them.
 * @returns {{ pending: number, levels: { level, records: { id, kind, title,
 *   was, edit_id, confidence, reason }[] }[] } | null}  edit_id: the pending
 *   Edit, null for a record whose level stands; was: the level it has now.
 *   null when no relevance Edit is pending.
 */
export async function rankedRelevance(db, pass, gaps) {
  const isPending = (gap) => gap?.outcome === 'proposed' && gap.edit?.state === 'pending'
  const pending = gaps.filter((g) => g.field === 'relevance' && isPending(g)).length
  if (!pending) return null
  const records = await rankedRecords(db, pass, gaps)
  const levels = RELEVANCE_LEVELS.map((level) => ({
    level,
    records: records
      .filter((r) => r.level === level)
      .sort((a, b) => a.row.title.localeCompare(b.row.title))
      .map(({ kind, row, gap }) => ({
        id: row.id,
        kind,
        title: row.title,
        was: row.relevance,
        edit_id: isPending(gap) ? gap.edit.id : null,
        confidence: isPending(gap) ? gap.edit.confidence : null,
        reason: gap?.reason ?? null,
      })),
  }))
  return { pending, levels: levels.filter((l) => l.records.length) }
}

// ============================================================================
// Finding and reading
// ============================================================================

/**
 * Everything the reader of one record needs, from the store alone: the
 * record; its `figures` (label, value, unit, standing, day), in display
 * order; its `changes` (kind, date, type, description, values), oldest first; its
 * `artifacts` (title, type, content, as_of, note); its Gaps in the Pass; where to look, in order: `documents`, the
 * Documents already linked to it (its sources), then `own_sites`, the hosts
 * its Entity declared its own in its Sweeps, then the web; `consulted_before`,
 * where an earlier Pass looked for the same fields and did not find them, or for
 * an open-ended one whatever it found (a
 * repeated Pass reads those Documents again only when they have changed);
 * and `collected`, the Documents the Pass collected for its Gaps so far.
 * @param {{ passId: string, recordId: string }} options
 * @returns {{ record, figures: object[], changes: object[], artifacts: object[], gaps: object[], documents: object[], own_sites: string[],
 *   consulted_before: object[], collected: object[] }}  each Document as
 *   describeDocument (../documents/store.mjs: publisher, own, tier);
 *   consulted_before with `fields`, those it was consulted for, and `newer`,
 *   the id of its address's latest snapshot when the text has changed since
 *   (else null); collected with `gap_fields`, the fields of the Gaps each was
 *   collected for.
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
  // Where the fields of its Gaps were last looked for, by an approved Pass,
  // and not found, or for an open-ended field whatever was found (then also
  // the Documents its rows were read in): each Document consulted, and its
  // address's latest snapshot when that is another.
  const openEnded = FIELDS.filter((f) => f.openEnded).map((f) => f.field)
  const before = await all(
    db,
    `SELECT c.document_id, array_agg(DISTINCT last.field ORDER BY last.field) AS fields,
            (SELECT n.id FROM sou_documents d JOIN sou_documents n ON n.url = d.url AND n.content_hash IS NOT NULL
             WHERE d.id = c.document_id ORDER BY n.fetched_at DESC, n.created_at DESC LIMIT 1) AS latest
     FROM (SELECT DISTINCT ON (g.field) g.field, g.outcome, g.consulted_ids, g.value
           FROM enrichment_gaps g JOIN enrichment_passes p ON p.id = g.pass_id
           WHERE g.record_table = $1 AND g.record_id = $2 AND g.field = ANY($3::text[]) AND p.approved_at IS NOT NULL
           ORDER BY g.field, p.approved_at DESC) last
     CROSS JOIN LATERAL unnest(last.consulted_ids || CASE WHEN last.field = ANY($4::text[])
       THEN ARRAY(SELECT (v ->> 'document_id')::uuid FROM jsonb_array_elements(last.value) v WHERE v ? 'document_id'
                  UNION SELECT d::uuid FROM jsonb_array_elements(last.value) v, jsonb_array_elements_text(v -> 'document_ids') d) END) AS c(document_id)
     WHERE last.outcome = 'not-found' OR last.field = ANY($4::text[])
     GROUP BY c.document_id ORDER BY c.document_id`,
    [table, recordId, gaps.map((g) => g.field), openEnded]
  )
  return {
    record,
    figures: (await one(db, `SELECT ${figuresJson(`f.${KIND_OF[table]}_id = $1`)} AS figures`, [recordId])).figures,
    changes: (await one(db, `SELECT ${changesJson(KIND_OF[table], '$1')} AS changes`, [recordId])).changes,
    artifacts: (await one(db, `SELECT ${artifactsJson(KIND_OF[table], '$1')} AS artifacts`, [recordId])).artifacts,
    gaps,
    documents: await Promise.all(sources.map((d) => describeDocument(db, d.document_id, record.entity_id))),
    consulted_before: await Promise.all(
      before.map(async (b) => ({
        ...(await describeDocument(db, b.document_id, record.entity_id)),
        fields: b.fields,
        newer: b.latest === b.document_id ? null : b.latest,
      }))
    ),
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

/**
 * An Entity's Provisions and Initiatives by check day, never checked first
 * and then the oldest: which root to run a Pass on next. Those over and
 * checked once come last: nothing in them goes stale.
 * @param {{ entity: string }} options  entity: id, slug or name.
 * @returns {{ id, title, kind, category, status, over, checked_on }[]}
 *   category: the root Category it is under (id, key, title), null without one.
 *   over: as isOver in app/src/lib/domain/government.ts says; keep the two the same.
 */
export async function recordsByCheckDay(db, { entity }) {
  const e = await findEntity(db, entity)
  return all(
    db,
    `WITH RECURSIVE roots AS (SELECT id, id AS root FROM tax_categories WHERE parent_id IS NULL
                              UNION ALL SELECT c.id, r.root FROM tax_categories c JOIN roots r ON c.parent_id = r.id),
          records AS (SELECT id, title, 'provision' AS kind, category_id, status, checked_on,
                             coalesce(status = 'ended', false) OR coalesce(ends_on < current_date, false) AS over
                      FROM gov_provisions WHERE entity_id = $1
                      UNION ALL
                      SELECT id, title, 'initiative', category_id, status, checked_on,
                             coalesce(status IN ('delivered', 'dropped'), false) OR coalesce(ended_on <= current_date, false)
                      FROM gov_initiatives WHERE entity_id = $1)
     SELECT r.id, r.title, r.kind, r.status, r.over, r.checked_on::text,
            CASE WHEN c.id IS NOT NULL THEN jsonb_build_object('id', c.id, 'key', c.key, 'title', c.title) END AS category
     FROM records r LEFT JOIN roots ON roots.id = r.category_id LEFT JOIN tax_categories c ON c.id = roots.root
     ORDER BY r.over AND r.checked_on IS NOT NULL, r.checked_on NULLS FIRST, c.order_index, r.title, r.id`,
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

