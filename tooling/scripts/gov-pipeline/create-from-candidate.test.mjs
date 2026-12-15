/**
 * Creating a Provision from a Candidate: which Candidates can be created, and
 * the parent the Provision keeps.
 * Runs against the local database, freshly seeded (`pnpm db:reset`); removes
 * what it wrote at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { resolveTarget, connect } from './target.mjs'
import { startRun, recordCandidates, proposeEdits, decideEdits, applyEdits } from './pipeline.mjs'

const ENTITY = 'Comune di Milano'
const TAG = `p${randomUUID().slice(0, 8)}`
const RUN_BY = `test:${TAG}`

let db
let n = 0
const key = (name) => `${TAG}-${name}-${++n}`

before(async () => {
  db = await connect(resolveTarget({ prod: false }))
})

after(async () => {
  // finally: an open connection would keep the test process alive.
  try {
    await db.query(`DELETE FROM gov_provisions WHERE slug LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM gov_initiatives WHERE slug LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM gov_pipeline_runs WHERE run_by = $1`, [RUN_BY])
    await db.query(`DELETE FROM gov_pipeline_candidates WHERE key LIKE $1`, [`${TAG}-%`])
  } finally {
    await db.end()
  }
})

const provisionWithSlug = async (slug) =>
  (await db.query(`SELECT * FROM gov_provisions WHERE slug = $1`, [slug])).rows[0]

// A network and one of its lines, both judged new, each with an approved
// create Edit. Returns the keys and the Edit ids.
async function networkAndLine() {
  const { id: runId } = await startRun(db, { entity: ENTITY, request: 'sweep', runBy: RUN_BY })
  const network = key('metropolitana')
  const line = key('linea-m1')
  const candidates = await recordCandidates(db, {
    runId,
    candidates: [
      { key: network, title: 'Metropolitana', verdict: 'new', status: 'active' },
      { key: line, title: 'Linea M1', verdict: 'new', status: 'active', parent_key: network },
    ],
  })
  assert.equal(candidates[1].parent_key, network)
  const [networkEdit, lineEdit] = await proposeEdits(db, {
    runId,
    edits: candidates.map((c) => ({ operation: 'create', candidate_id: c.id, class: 'identity', confidence: 1 })),
  })
  await decideEdits(db, { runId, decision: 'approve', by: 'Tester' })
  return { network, line, networkEdit: networkEdit.id, lineEdit: lineEdit.id }
}

test("a Provision created from a Candidate with a parent sits under the parent's Provision", async () => {
  const { network, line, networkEdit, lineEdit } = await networkAndLine()
  await applyEdits(db, { ids: [networkEdit] })
  await applyEdits(db, { ids: [lineEdit] })

  assert.equal((await provisionWithSlug(line)).parent_id, (await provisionWithSlug(network)).id)
  assert.equal((await provisionWithSlug(network)).parent_id, null)
})

test('the parent is set as well when the child is created first', async () => {
  const { network, line, networkEdit, lineEdit } = await networkAndLine()
  await applyEdits(db, { ids: [lineEdit] })
  assert.equal((await provisionWithSlug(line)).parent_id, null)

  await applyEdits(db, { ids: [networkEdit] })
  assert.equal((await provisionWithSlug(line)).parent_id, (await provisionWithSlug(network)).id)
})

test('a Candidate judged same-as-existing whose row is not there can be created', async () => {
  const { id: runId } = await startRun(db, { entity: ENTITY, request: 'migration', runBy: RUN_BY })
  const k = key('pedaggi-urbani')
  const [candidate] = await recordCandidates(db, {
    runId,
    candidates: [{ key: k, title: 'Pedaggi urbani', verdict: 'same-as-existing', status: 'active' }],
  })
  await proposeEdits(db, {
    runId,
    edits: [{ operation: 'create', candidate_id: candidate.id, class: 'identity', confidence: 1 }],
  })
  await decideEdits(db, { runId, decision: 'approve', by: 'Tester' })
  await applyEdits(db, { runId })

  assert.equal((await provisionWithSlug(k)).title, 'Pedaggi urbani')
})

// A Candidate judged new and the create Edit for it, not yet proposed.
async function candidateToCreate() {
  const { id: runId } = await startRun(db, { entity: ENTITY, request: 'sweep', runBy: RUN_BY })
  const [candidate] = await recordCandidates(db, {
    runId,
    candidates: [{ key: key('zone-30'), title: 'Zone 30', verdict: 'new', status: 'active' }],
  })
  return { runId, create: { operation: 'create', candidate_id: candidate.id, class: 'identity', confidence: 1 } }
}

test('a Candidate with a create Edit waiting cannot get a second one', async () => {
  const { runId, create } = await candidateToCreate()
  const [first] = await proposeEdits(db, { runId, edits: [create] })
  await assert.rejects(proposeEdits(db, { runId, edits: [create] }), /already has a create Edit pending/)

  await decideEdits(db, { ids: [first.id], decision: 'approve', by: 'Tester' })
  await assert.rejects(proposeEdits(db, { runId, edits: [create] }), /already has a create Edit approved/)
})

test('a Candidate whose create Edit was rejected can be proposed again', async () => {
  const { runId, create } = await candidateToCreate()
  const [first] = await proposeEdits(db, { runId, edits: [create] })
  await decideEdits(db, { ids: [first.id], decision: 'reject', by: 'Tester' })
  const [second] = await proposeEdits(db, { runId, edits: [create] })
  assert.equal(second.state, 'pending')
})

test('a create that gives no status writes the old defaults: active for a Provision, planned for an Initiative', async () => {
  const { id: runId } = await startRun(db, { entity: ENTITY, request: 'sweep', runBy: RUN_BY })
  const { rows: [milano] } = await db.query(`SELECT id FROM gov_entities WHERE name = $1`, [ENTITY])
  const [provision, initiative] = [key('bike-sharing'), key('nuova-piscina')]
  await proposeEdits(db, {
    runId,
    edits: [
      { operation: 'create', target_table: 'gov_provisions', payload: { entity_id: milano.id, title: 'Bike sharing', slug: provision }, class: 'identity', confidence: 1 },
      { operation: 'create', target_table: 'gov_initiatives', payload: { entity_id: milano.id, title: 'Nuova piscina', slug: initiative }, class: 'identity', confidence: 1 },
    ],
  })
  await decideEdits(db, { runId, decision: 'approve', by: 'Tester' })
  await applyEdits(db, { runId })
  assert.equal((await provisionWithSlug(provision)).status, 'active')
  assert.equal((await db.query(`SELECT status FROM gov_initiatives WHERE slug = $1`, [initiative])).rows[0].status, 'planned')
})
