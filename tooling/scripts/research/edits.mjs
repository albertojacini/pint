/**
 * Edits: the only way researched data is written to the tables Pint shows
 * (docs/adr/0001-prod-is-the-source-of-truth.md). An Edit is proposed by a
 * pipeline, approved or rejected by the user, and applied here. Applied Edits
 * are kept as the record of where each row came from. Vocabulary:
 * GLOSSARY.md, "Pipeline". Field meanings: app/src/lib/db/schema/research.ts.
 *
 * Only `create` is built: the record of a Candidate the Inventory accepted.
 *
 * Every function takes `db`, a connected pg client (../db/target.mjs).
 */

import { one, all, insert, update, inTransaction } from '../db/sql.mjs'
import { linkRecordDocuments } from '../inventory/store.mjs'

// Candidate's Verdict -> the table its record is in, and the Candidate's link to it.
const RECORD_OF = {
  provision: { table: 'gov_provisions', link: 'provision_id' },
  initiative: { table: 'gov_initiatives', link: 'initiative_id' },
}

const EDIT = `
  SELECT e.*,
         CASE WHEN c.id IS NULL THEN NULL ELSE jsonb_build_object(
           'id', c.id, 'key', c.key, 'title', c.title, 'verdict', c.verdict, 'reason', c.reason) END AS candidate
  FROM research_edits e LEFT JOIN inventory_candidates c ON c.id = e.candidate_id`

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
  if (candidate.tagline) record.tagline = candidate.tagline
  if (candidate.status) record.status = candidate.status
  if (table === 'gov_initiatives' && candidate.first_named_on) {
    record.first_named_on = candidate.first_named_on
    // The Administration in office the day the end state was first named launched it.
    const launched = await one(
      db,
      `SELECT id FROM gov_administrations WHERE entity_id = $1 AND term_start::date <= $2::date
         AND (term_end IS NULL OR $2::date < term_end::date) ORDER BY term_start DESC LIMIT 1`,
      [candidate.entity_id, candidate.first_named_on]
    )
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

/**
 * Propose Edits. Each is checked before it is stored, and one bad Edit stores
 * none. They are applied in the order given.
 * @param {{ by: string, sweepId?: string, edits: object[] }} options
 *   by: who proposes. sweepId: the Sweep that proposes them, when one does.
 *   Each Edit: { operation, candidate_id, confidence, payload? }
 *   operation: `create`, the record of an accepted Candidate, which has none
 *   yet and no create waiting. The row starts from the Candidate (Entity,
 *   title, slug = key, tagline, Category, parent's record; status and
 *   first-named day when read); payload fields are set over it.
 *   confidence: 0 to 1, how sure the proposer is.
 * @returns the Edits as stored, pending.
 */
export async function proposeEdits(db, { by, sweepId, edits }) {
  return inTransaction(db, async () => {
    const stored = []
    for (const { operation, candidate_id, confidence, payload = {} } of edits) {
      if (operation !== 'create') throw new Error(`Operation "${operation}" is not built yet: only create is`)
      const candidate = await one(db, `SELECT * FROM inventory_candidates WHERE id = $1`, [candidate_id])
      if (!candidate) throw new Error(`No Candidate ${candidate_id}`)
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
      await recordFromCandidate(db, candidate)
      const { id } = await insert(db, 'research_edits', {
        operation,
        target_table: target.table,
        candidate_id: candidate.id,
        payload,
        confidence,
        proposed_by: by,
        sweep_id: sweepId ?? null,
      })
      const edit = await one(db, `${EDIT} WHERE e.id = $1`, [id])
      await logToSweep(db, edit, 'proposed', candidate.title)
      stored.push(edit)
    }
    return stored
  })
}

/**
 * Pending Edits for approval, least sure first, then as proposed, each with
 * its `candidate` (key, title, verdict, reason).
 * @param {{ sweepId?: string }} options  sweepId: only those a Sweep proposed.
 */
export function pendingEdits(db, { sweepId } = {}) {
  return all(
    db,
    `${EDIT} WHERE e.state = 'pending' AND ($1::uuid IS NULL OR e.sweep_id = $1) ORDER BY e.confidence, e.seq`,
    [sweepId ?? null]
  )
}

/**
 * Approve or reject pending Edits: the ones named, or all pending Edits of a
 * Sweep. Deciding writes nothing to the tables Pint shows.
 * @param {{ ids?: string[], sweepId?: string, decision: 'approved'|'rejected', by: string }} options
 * @returns the Edits decided, with who decided and when.
 */
export async function decideEdits(db, { ids, sweepId, decision, by }) {
  if (!['approved', 'rejected'].includes(decision)) throw new Error(`Decision "${decision}": approved or rejected`)
  if (!ids && !sweepId) throw new Error('Name the Edits to decide, or the Sweep that proposed them')
  return inTransaction(db, async () => {
    const decided = await all(
      db,
      `UPDATE research_edits SET state = $1, decided_by = $2, decided_at = now()
       WHERE state = 'pending' AND (id = ANY($3::uuid[]) OR sweep_id = $4) RETURNING id`,
      [decision, by, ids ?? [], sweepId ?? null]
    )
    const edits = await all(db, `${EDIT} WHERE e.id = ANY($1::uuid[]) ORDER BY e.seq`, [decided.map((e) => e.id)])
    for (const edit of edits) await logToSweep(db, edit, decision, edit.candidate?.title ?? edit.target_id)
    return edits
  })
}

/**
 * Write approved Edits to the tables Pint shows, one transaction each, in the
 * order they were proposed: the ones named, or the approved Edits of a Sweep.
 * Edits that are not approved are left alone, so applying again writes
 * nothing. A create also links the new record to the Documents its
 * Candidate's Mentions are in.
 * @param {{ ids?: string[], sweepId?: string }} options
 * @returns the Edits applied, each with the `target_id` of the row written.
 */
export async function applyEdits(db, { ids, sweepId }) {
  if (!ids && !sweepId) throw new Error('Name the Edits to apply, or the Sweep that proposed them')
  const approved = await all(
    db,
    `SELECT * FROM research_edits WHERE state = 'approved' AND (id = ANY($1::uuid[]) OR sweep_id = $2) ORDER BY seq`,
    [ids ?? [], sweepId ?? null]
  )
  const applied = []
  for (const edit of approved) {
    await inTransaction(db, async () => {
      const candidate = await one(db, `SELECT * FROM inventory_candidates WHERE id = $1`, [edit.candidate_id])
      const { table, record } = await recordFromCandidate(db, candidate, { applying: true })
      const row = await insert(db, table, { ...record, ...edit.payload })
      await update(db, 'inventory_candidates', candidate.id, { [RECORD_OF[candidate.verdict].link]: row.id, updated_at: new Date() })
      await linkRecordDocuments(db, candidate.id, edit.sweep_id)
      const done = await update(db, 'research_edits', edit.id, { state: 'applied', target_id: row.id, applied_at: new Date() })
      await logToSweep(db, done, 'applied', row.title)
    })
    applied.push(await one(db, `${EDIT} WHERE e.id = $1`, [edit.id]))
  }
  return applied
}
