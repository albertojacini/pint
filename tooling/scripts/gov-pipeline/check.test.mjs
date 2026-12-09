/**
 * The check over an Entity's Candidates.
 * Runs against the local database, freshly seeded (`pnpm db:reset`); removes
 * what it wrote at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { resolveTarget, connect } from './target.mjs'
import { startRun, recordCandidates } from './pipeline.mjs'
import { checkCandidates } from './check.mjs'

const ENTITY = 'Comune di Milano'
const TAG = `k${randomUUID().slice(0, 8)}`
const RUN_BY = `test:${TAG}`

let db
let runId

before(async () => {
  db = await connect(resolveTarget({ prod: false }))
  runId = (await startRun(db, { entity: ENTITY, request: 'sweep', runBy: RUN_BY })).id
})

after(async () => {
  // finally: an open connection would keep the test process alive.
  try {
    await db.query(`DELETE FROM gov_pipeline_runs WHERE run_by = $1`, [RUN_BY])
    await db.query(`DELETE FROM gov_pipeline_candidates WHERE key LIKE $1`, [`${TAG}-%`])
  } finally {
    await db.end()
  }
})

const sound = (fields) => ({
  title: `Zone 30 ${TAG}`,
  verdict: 'new',
  reason: 'Listed as its own service',
  tagline: 'Strade a 30 km/h',
  status: 'active',
  ...fields,
})
// The problems of this file's Candidates: other Candidates of the Entity are not its business.
const problems = async () => (await checkCandidates(db, { entity: ENTITY })).filter((p) => p.includes(TAG))

test('sound Candidates have no problems', async () => {
  await recordCandidates(db, {
    runId,
    candidates: [
      sound({ key: `${TAG}-tpl`, title: `Trasporto pubblico ${TAG}`, names: [`TPL ${TAG}`] }),
      sound({ key: `${TAG}-metro`, title: `Metropolitana ${TAG}`, parent_key: `${TAG}-tpl` }),
      { key: `${TAG}-pums`, title: `PUMS ${TAG}`, verdict: 'not-a-provision', reason: 'A plan' },
    ],
  })
  assert.deepEqual(await problems(), [])
})

test('a Candidate without a reason is a problem', async () => {
  await recordCandidates(db, {
    runId,
    candidates: [{ key: `${TAG}-no-reason`, title: `Biciplan ${TAG}`, verdict: 'other-entity' }],
  })
  assert.deepEqual(await problems(), [`${TAG}-no-reason: no reason`])
  await recordCandidates(db, { runId, candidates: [{ key: `${TAG}-no-reason`, reason: 'A plan of the Città Metropolitana' }] })
})

test('an accepted Provision needs a tagline and a status that exists', async () => {
  await recordCandidates(db, {
    runId,
    candidates: [{ key: `${TAG}-thin`, title: `Car sharing ${TAG}`, verdict: 'new', reason: 'r', status: 'running' }],
  })
  assert.deepEqual(await problems(), [
    `${TAG}-thin: an accepted Provision without a tagline`,
    `${TAG}-thin: an accepted Provision with status "running"`,
  ])
  await recordCandidates(db, { runId, candidates: [{ key: `${TAG}-thin`, tagline: 't', status: 'active' }] })
})

test('a parent must exist and be accepted', async () => {
  await recordCandidates(db, {
    runId,
    candidates: [
      sound({ key: `${TAG}-orphan`, title: `Linea M1 ${TAG}`, parent_key: `${TAG}-nowhere` }),
      sound({ key: `${TAG}-under-plan`, title: `Linea M2 ${TAG}`, parent_key: `${TAG}-pums` }),
    ],
  })
  assert.deepEqual(await problems(), [
    `${TAG}-orphan: parent "${TAG}-nowhere" does not exist`,
    `${TAG}-under-plan: parent "${TAG}-pums" is not accepted`,
  ])
  await recordCandidates(db, {
    runId,
    candidates: [
      { key: `${TAG}-orphan`, parent_key: `${TAG}-metro` },
      { key: `${TAG}-under-plan`, parent_key: `${TAG}-metro` },
    ],
  })
})

test('a name two accepted Candidates answer to is a problem, whatever the case', async () => {
  await recordCandidates(db, {
    runId,
    candidates: [sound({ key: `${TAG}-tram`, title: `Rete tranviaria ${TAG}`, names: [`tpl ${TAG}`] })],
  })
  assert.deepEqual(await problems(), [`"tpl ${TAG}": answered to by ${TAG}-tpl and ${TAG}-tram`])
})
