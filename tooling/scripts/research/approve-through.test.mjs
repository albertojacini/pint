/**
 * "Approve everything above this line": a Sweep's pending Edits approved in
 * the approval table's order, least sure first, up to and including one.
 * Runs against the local database, seeded (`pnpm db:reset`). The file makes
 * an Entity of its own, so it shares no Sweep with the other files, and
 * removes it and everything it wrote at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { resolveTarget, connect } from '../db/target.mjs'
import { insert } from '../db/sql.mjs'
import { proposeEdits, pendingEdits, approveThrough } from './edits.mjs'
import { startSweep, recordCandidates } from '../inventory/store.mjs'

const TAG = `t${randomUUID().slice(0, 8)}`
const BY = `test:${TAG}`

let db
let entity

before(async () => {
  db = await connect(resolveTarget({ prod: false }))
  entity = await insert(db, 'gov_entities', { name: `Comune di ${TAG}`, slug: `comune-di-${TAG}`, language: 'it-IT', type: 'city' })
})

after(async () => {
  try {
    await db.query(`DELETE FROM research_edits WHERE proposed_by = $1`, [BY])
    await db.query(`DELETE FROM inventory_sweeps WHERE started_by = $1`, [BY])
    await db.query(`DELETE FROM inventory_candidates WHERE entity_id = $1`, [entity.id])
    await db.query(`DELETE FROM gov_entities WHERE id = $1`, [entity.id])
  } finally {
    await db.end()
  }
})

test("approving through an Edit approves it and every pending Edit above it in the approval table, and nothing below", async () => {
  const sweep = await startSweep(db, { entity: entity.slug, category: 'health', by: BY })
  const titles = ['Consultorio', 'Farmacie comunali', 'Guardia medica', 'Centro vaccinale']
  const candidates = await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: titles.map((title) => ({ key: `${TAG}-${title.toLowerCase().replace(/ /g, '-')}`, title, category: 'health', verdict: 'provision', reason: 'A service' })),
  })
  // Proposed in one order, listed least sure first.
  const confidence = { Consultorio: 0.9, 'Farmacie comunali': 0.4, 'Guardia medica': 0.6, 'Centro vaccinale': 0.95 }
  await proposeEdits(db, {
    by: BY,
    sweepId: sweep.id,
    edits: candidates.map((c) => ({ operation: 'create', candidate_id: c.id, confidence: confidence[c.title] })),
  })
  const table = await pendingEdits(db, { sweepId: sweep.id })
  assert.deepEqual(table.map((e) => e.candidate.title), ['Farmacie comunali', 'Guardia medica', 'Consultorio', 'Centro vaccinale'])

  const approved = await approveThrough(db, { sweepId: sweep.id, editId: table[2].id, by: BY })
  assert.deepEqual(approved.map((e) => [e.candidate.title, e.state, e.decided_by]), [
    ['Farmacie comunali', 'approved', BY],
    ['Guardia medica', 'approved', BY],
    ['Consultorio', 'approved', BY],
  ])
  assert.deepEqual((await pendingEdits(db, { sweepId: sweep.id })).map((e) => e.candidate.title), ['Centro vaccinale'])

  // The line must be a pending Edit of the Sweep.
  await assert.rejects(approveThrough(db, { sweepId: sweep.id, editId: table[0].id, by: BY }), /not a pending Edit of Sweep/)
})
