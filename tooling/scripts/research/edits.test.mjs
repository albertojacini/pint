/**
 * Edits proposed by a Sweep, decided by the user and applied. Runs against the
 * local database, seeded (`pnpm db:reset`). Every key (and so every slug)
 * carries a tag unique to this run, and everything the file wrote is removed
 * at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { resolveTarget, connect } from '../db/target.mjs'
import { proposeEdits, pendingEdits, decideEdits, applyEdits } from './edits.mjs'
import { startSweep, recordCandidates, findCandidates } from '../inventory/store.mjs'

// Not the Entity and root pairs the Inventory's tests sweep: the files run at
// once, and an Entity has one open Sweep per root Category.
const ENTITY = 'regione-lombardia'
const TAG = `t${randomUUID().slice(0, 8)}`
const BY = `test:${TAG}`

let db
let sweepId
let n = 0
// A key (and so a slug) unique to this run of the file.
const key = (name) => `${TAG}-${name}-${++n}`

before(async () => {
  db = await connect(resolveTarget({ prod: false }))
  // One Sweep serves every test: they differ by Candidate.
  sweepId = (await startSweep(db, { entity: ENTITY, category: 'transport-and-infrastructure', by: BY })).id
})

after(async () => {
  // finally: an open connection would keep the test process alive.
  try {
    await db.query(`DELETE FROM gov_provisions WHERE slug LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM gov_initiatives WHERE slug LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM research_edits WHERE proposed_by = $1`, [BY])
    await db.query(`DELETE FROM inventory_candidates WHERE key LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM inventory_sweeps WHERE started_by = $1`, [BY])
  } finally {
    await db.end()
  }
})

const row = async (table, id) => (await db.query(`SELECT * FROM ${table} WHERE id = $1`, [id])).rows[0]
const candidate = async (k, entity = ENTITY) => (await findCandidates(db, { entity, key: k }))[0]
const day = (d) => d && `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// A Candidate judged a Provision, recorded in the Sweep.
async function accepted(fields = {}, sweep = sweepId) {
  const [c] = await recordCandidates(db, {
    sweepId: sweep,
    candidates: [
      {
        key: key('zone-30'),
        title: 'Zone 30',
        category: 'roads-and-streets',
        verdict: 'provision',
        reason: 'Listed as its own service',
        tagline: 'Strade con limite a 30 km/h',
        status: 'active',
        ...fields,
      },
    ],
  })
  return c
}

const propose = (c, more = {}, sweep = sweepId) =>
  proposeEdits(db, { by: BY, sweepId: sweep, edits: [{ operation: 'create', candidate_id: c.id, confidence: 0.9, ...more }] })

// Propose, approve and apply the create Edit of a Candidate. @returns the applied Edit.
async function create(c, sweep = sweepId) {
  const [edit] = await propose(c, {}, sweep)
  await decideEdits(db, { ids: [edit.id], decision: 'approved', by: BY })
  const [applied] = await applyEdits(db, { ids: [edit.id] })
  return applied
}

test('an approved create Edit, applied, makes the Provision its Candidate describes', async () => {
  const c = await accepted()
  const [edit] = await propose(c)
  await decideEdits(db, { ids: [edit.id], decision: 'approved', by: BY })
  const [applied] = await applyEdits(db, { sweepId })

  assert.equal(applied.state, 'applied')
  const { provision_id } = await candidate(c.key)
  assert.equal(applied.target_id, provision_id)
  const provision = await row('gov_provisions', provision_id)
  assert.deepEqual(
    [provision.title, provision.slug, provision.tagline, provision.status, provision.category_id],
    ['Zone 30', c.key, 'Strade con limite a 30 km/h', 'active', c.category.id]
  )
})

test('a Candidate judged an Initiative becomes an Initiative with its Category, status and first-named day', async () => {
  const c = await accepted({
    key: key('prolungamento-m1'),
    title: 'Prolungamento M1',
    category: 'public-transport',
    verdict: 'initiative',
    status: 'in_progress',
    first_named_on: '2019-03-04',
  })
  await create(c)

  const { initiative_id, provision_id } = await candidate(c.key)
  assert.equal(provision_id, null)
  const initiative = await row('gov_initiatives', initiative_id)
  assert.deepEqual(
    [initiative.title, initiative.slug, initiative.status, initiative.category_id, day(initiative.first_named_on)],
    ['Prolungamento M1', c.key, 'in_progress', c.category.id, '2019-03-04']
  )
})

test('status and first-named day are written only when the Candidate carries them', async () => {
  const provision = await accepted({ status: undefined })
  const initiative = await accepted({ key: key('nuova-tramvia'), title: 'Nuova tramvia', verdict: 'initiative', status: undefined })
  await create(provision)
  await create(initiative)

  assert.equal((await row('gov_provisions', (await candidate(provision.key)).provision_id)).status, null)
  const stored = await row('gov_initiatives', (await candidate(initiative.key)).initiative_id)
  assert.deepEqual([stored.status, stored.first_named_on, stored.administration_id], [null, null, null])
})

test('an Initiative whose first-named day is known is launched by the Administration in office that day', async () => {
  // Milano has Administrations in the seed; Lombardia has none.
  const milano = (await startSweep(db, { entity: 'comune-di-milano', category: 'defence-and-foreign-affairs', by: BY })).id
  const c = await accepted(
    { key: key('gemellaggio'), title: 'Nuovo gemellaggio', category: 'defence-and-foreign-affairs', verdict: 'initiative', status: undefined, first_named_on: '2018-05-02' },
    milano
  )
  await create(c, milano)

  const initiative = await row('gov_initiatives', (await candidate(c.key, 'comune-di-milano')).initiative_id)
  const { rows } = await db.query(`SELECT name FROM gov_administrations WHERE id = $1`, [initiative.administration_id])
  assert.equal(rows[0].name, 'Milan City Council 2016-2021')
})

test('a child Provision is put under its parent\'s record', async () => {
  const parent = await accepted({ key: key('ztl'), title: 'ZTL' })
  const child = await accepted({ key: key('ztl-centro'), title: 'ZTL Centro', parent_key: parent.key })
  const [parentEdit] = await propose(parent)
  const [childEdit] = await propose(child)
  await decideEdits(db, { ids: [parentEdit.id, childEdit.id], decision: 'approved', by: BY })
  await applyEdits(db, { ids: [childEdit.id, parentEdit.id] })

  const [p, c] = [await candidate(parent.key), await candidate(child.key)]
  assert.equal((await row('gov_provisions', c.provision_id)).parent_id, p.provision_id)
})

test('nothing is written until the user approves, and a rejected Edit never is', async () => {
  const [waiting, refused] = [await accepted(), await accepted()]
  const [pending] = await propose(waiting)
  const [rejected] = await propose(refused)
  const [decided] = await decideEdits(db, { ids: [rejected.id], decision: 'rejected', by: BY })
  assert.deepEqual([decided.state, decided.decided_by, decided.decided_at instanceof Date], ['rejected', BY, true])

  const applied = await applyEdits(db, { ids: [pending.id, rejected.id] })
  assert.deepEqual(applied, [])
  assert.equal((await candidate(waiting.key)).provision_id, null)
  assert.equal((await candidate(refused.key)).provision_id, null)
})

test('applying twice changes nothing the second time', async () => {
  const c = await accepted()
  const applied = await create(c)
  const again = await applyEdits(db, { ids: [applied.id] })

  assert.deepEqual(again, [])
  const { rows } = await db.query(`SELECT count(*)::int AS n FROM gov_provisions WHERE slug = $1`, [c.key])
  assert.equal(rows[0].n, 1)
})

test('pending Edits are listed for approval least sure first, each with its Candidate', async () => {
  const [sure, unsure] = [await accepted(), await accepted()]
  await propose(sure, { confidence: 0.95 })
  await propose(unsure, { confidence: 0.4 })

  const mine = (await pendingEdits(db, { sweepId })).filter((e) => [sure.key, unsure.key].includes(e.candidate.key))
  assert.deepEqual(mine.map((e) => [e.candidate.key, e.confidence]), [[unsure.key, 0.4], [sure.key, 0.95]])
  assert.equal(mine[0].candidate.reason, 'Listed as its own service')
})

test('only an accepted Candidate can be created, and only once', async () => {
  const [rejected] = await recordCandidates(db, {
    sweepId,
    candidates: [{ key: key('pums'), title: 'PUMS', category: 'transport-and-infrastructure', verdict: 'neither', reason: 'A plan stating intended actions' }],
  })
  await assert.rejects(propose(rejected), /neither/)

  const c = await accepted()
  await propose(c)
  await assert.rejects(propose(c), /already/)
  const done = await accepted()
  await create(done)
  await assert.rejects(propose(done), /already/)
})
