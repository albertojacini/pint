/**
 * Initiatives through the pipeline: from Candidate to gov_initiatives row,
 * what enrichment lists and writes, and the Provisions an Initiative targets.
 *
 * Runs against the local database, freshly seeded (`pnpm db:reset`). Every
 * test works on its own Run with keys no seed uses, and everything the file
 * wrote is removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { resolveTarget, connect } from './target.mjs'
import {
  startRun,
  recordCandidates,
  proposeEdits,
  listPendingEdits,
  decideEdits,
  applyEdits,
  findEntity,
  findInitiatives,
  findAdministrations,
  findCategories,
} from './pipeline.mjs'
import { checkCandidates } from './check.mjs'

const ENTITY = 'Comune di Milano'
const TAG = `i${randomUUID().slice(0, 8)}`
const RUN_BY = `test:${TAG}`
const PAGE = ['https://example.org/opere/prolungamento-m1']
// The tree in git: tooling/scripts/categories/tree.mjs
const TRAFFIC = 'Transport and Infrastructure > Traffic Management'

let db
let n = 0
const key = (name) => `${TAG}-${name}-${++n}`

before(async () => {
  db = await connect(resolveTarget({ prod: false }))
})

after(async () => {
  // finally: an open connection would keep the test process alive.
  try {
    await db.query(`DELETE FROM gov_changes WHERE description = $1`, [TAG])
    await db.query(`DELETE FROM gov_initiatives WHERE slug LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM gov_provisions WHERE slug LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM gov_pipeline_runs WHERE run_by = $1`, [RUN_BY])
    await db.query(`DELETE FROM gov_pipeline_candidates WHERE key LIKE $1`, [`${TAG}-%`])
  } finally {
    await db.end()
  }
})

const run = (request = 'enrich') => startRun(db, { entity: ENTITY, request, runBy: RUN_BY })
const rowOf = async (table, id) => (await db.query(`SELECT * FROM ${table} WHERE id = $1`, [id])).rows[0]
const initiative = (id) => rowOf('gov_initiatives', id)
const found = async (id, options = {}) =>
  (await findInitiatives(db, { entity: ENTITY, ...options })).find((i) => i.id === id)

async function approveAndApply(edits) {
  const ids = edits.map((e) => e.id)
  await decideEdits(db, { ids, decision: 'approve', by: 'Tester' })
  return applyEdits(db, { ids })
}

// A Candidate judged to be a new Initiative, and the Run it was found in.
async function acceptedCandidate(fields = {}) {
  const { id: runId } = await run('vet')
  const [candidate] = await recordCandidates(db, {
    runId,
    candidates: [
      {
        kind: 'initiative',
        key: key('prolungamento-m1'),
        title: 'Prolungamento M1 a Baggio',
        verdict: 'new',
        reason: 'In the programme of works with its own cost',
        tagline: 'Tre nuove stazioni a ovest di Bisceglie',
        status: 'in_progress',
        mentions: [{ wording: 'Prolungamento M1 Baggio', url: PAGE[0], seen_on: '2026-12-08' }],
        ...fields,
      },
    ],
  })
  return { runId, candidate }
}

// An accepted Initiative as the inventory leaves it: identity only, written
// by an applied create Edit. Returns its id and its Candidate.
async function acceptedInitiative(fields = {}) {
  const { runId, candidate } = await acceptedCandidate(fields)
  const [edit] = await proposeEdits(db, {
    runId,
    edits: [{ operation: 'create', candidate_id: candidate.id, class: 'identity', confidence: 1 }],
  })
  const [applied] = await approveAndApply([edit])
  return { id: applied.target_id, candidate }
}

// A Provision to target: a fixture, written straight to the table.
async function provision(fields = {}) {
  const record = { entity_id: (await findEntity(db, ENTITY)).id, title: 'Linea M1', slug: key('linea-m1'), ...fields }
  const columns = Object.keys(record)
  const { rows } = await db.query(
    `INSERT INTO gov_provisions (${columns.join(', ')}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
    Object.values(record)
  )
  return rows[0].id
}

// The update Edit an enrichment proposes, every payload field read at PAGE.
const enrichment = (id, payload, fields = {}) => ({
  operation: 'update',
  target_table: 'gov_initiatives',
  target_id: id,
  class: 'enrichment',
  confidence: 0.8,
  payload,
  sources: Object.fromEntries(Object.keys(payload).map((field) => [field, PAGE])),
  ...fields,
})

// The create Edit that says an Initiative targets a Provision.
const targeting = (initiative_id, provision_id, effect = 'changes') => ({
  operation: 'create',
  target_table: 'gov_initiative_provisions',
  class: 'target',
  confidence: 0.8,
  payload: { initiative_id, provision_id, effect },
  sources: { initiative_id: PAGE, provision_id: PAGE, effect: PAGE },
})

test('an approved create Edit for an initiative Candidate becomes an Initiative linked from its Edit and its Candidate', async () => {
  const { runId, candidate } = await acceptedCandidate()

  const [edit] = await proposeEdits(db, {
    runId,
    edits: [{ operation: 'create', candidate_id: candidate.id, class: 'identity', confidence: 0.9 }],
  })
  assert.equal(edit.target_table, 'gov_initiatives')
  const [applied] = await approveAndApply([edit])

  const row = await initiative(applied.target_id)
  assert.deepEqual(
    [row.entity_id, row.title, row.slug, row.tagline, row.status],
    [candidate.entity_id, 'Prolungamento M1 a Baggio', candidate.key, 'Tre nuove stazioni a ovest di Bisceglie', 'in_progress']
  )
  const stored = await rowOf('gov_pipeline_candidates', candidate.id)
  assert.equal(stored.initiative_id, row.id)
  assert.equal(stored.provision_id, null)
})

test('a Candidate becomes a row of its own kind only', async () => {
  const { runId, candidate } = await acceptedCandidate()
  await assert.rejects(
    proposeEdits(db, {
      runId,
      edits: [{ operation: 'create', candidate_id: candidate.id, target_table: 'gov_provisions', class: 'identity', confidence: 1 }],
    }),
    /is of kind initiative: it cannot become a row of gov_provisions/
  )
})

test('each of the two "not" Verdicts goes with its own kind', async () => {
  const { id: runId } = await run('sweep')
  const record = (kind, verdict) =>
    recordCandidates(db, { runId, candidates: [{ kind, key: key('zone-30'), title: 'Zone 30', verdict, reason: 'x' }] })

  await assert.rejects(record('initiative', 'not-a-provision'), /cannot be not-a-provision \(use not-an-initiative\)/)
  await assert.rejects(record('provision', 'not-an-initiative'), /cannot be not-an-initiative \(use not-a-provision\)/)

  const [rejected] = await record('initiative', 'not-an-initiative')
  await assert.rejects(
    proposeEdits(db, { runId, edits: [{ operation: 'create', candidate_id: rejected.id, class: 'identity', confidence: 1 }] }),
    /its verdict is not-an-initiative/
  )
})

test('an accepted Initiative needs a tagline and a status of an Initiative, and has no parent', async () => {
  const { candidate: sound } = await acceptedCandidate()
  const { candidate: thin } = await acceptedCandidate({ tagline: undefined, status: 'active', parent_key: sound.key })

  const problems = (await checkCandidates(db, { entity: ENTITY })).filter((line) => line.startsWith(`${thin.key}:`))
  assert.deepEqual(problems, [
    `${thin.key}: an accepted Initiative without a tagline`,
    `${thin.key}: an accepted Initiative with status "active"`,
    `${thin.key}: an Initiative has no parent`,
  ])
})

test('enriching an Initiative sets its dates, costs and Administration, and shows what they replace', async () => {
  const { id } = await acceptedInitiative()
  const [administration] = await findAdministrations(db, { entity: ENTITY, on: '2022-03-01' })
  const payload = {
    administration_id: administration.id,
    started_on: '2023-05-02',
    target_on: '2028-12-31',
    planned_cost: 140000000,
    currency: 'EUR',
    description: 'Il Comune realizza *tre stazioni* a ovest di **Bisceglie**.',
  }

  const { id: runId } = await run()
  const [edit] = await proposeEdits(db, { runId, edits: [enrichment(id, payload)] })
  const [pending] = await listPendingEdits(db, { runId })
  assert.deepEqual(pending.target, { id, title: 'Prolungamento M1 a Baggio', slug: pending.target.slug })
  assert.deepEqual(pending.current, {
    administration_id: null,
    started_on: null,
    target_on: null,
    planned_cost: null,
    currency: null,
    description: null,
  })
  await approveAndApply([edit])

  const listed = await found(id)
  assert.deepEqual(
    [listed.administration, listed.started_on, listed.target_on, listed.planned_cost, listed.currency, listed.description],
    [administration.name, '2023-05-02', '2028-12-31', 140000000, 'EUR', payload.description]
  )
  assert.deepEqual(listed.lacking, ['targets'])
})

test('a cost is written with its currency, unless the Initiative already has one', async () => {
  const { id } = await acceptedInitiative()
  const { id: runId } = await run()

  await assert.rejects(
    proposeEdits(db, { runId, edits: [enrichment(id, { planned_cost: 140000000 })] }),
    /A cost needs its currency/
  )
  await approveAndApply(await proposeEdits(db, { runId, edits: [enrichment(id, { planned_cost: 140000000, currency: 'EUR' })] }))
  await approveAndApply(await proposeEdits(db, { runId, edits: [enrichment(id, { actual_cost: 151000000 })] }))

  const row = await initiative(id)
  assert.deepEqual([Number(row.planned_cost), Number(row.actual_cost), row.currency], [140000000, 151000000, 'EUR'])
})

test('which fields an Initiative lacks follows its status', async () => {
  const always = ['administration_id', 'target_on', 'planned_cost', 'description', 'targets']
  const lackingWith = async (status) => (await found((await acceptedInitiative({ status })).id)).lacking.sort()

  assert.deepEqual(await lackingWith('planned'), [...always].sort())
  assert.deepEqual(await lackingWith('in_progress'), [...always, 'started_on'].sort())
  for (const status of ['delivered', 'dropped']) {
    assert.deepEqual(await lackingWith(status), [...always, 'started_on', 'ended_on', 'actual_cost'].sort())
  }
})

test('only accepted Initiatives lacking a field are listed, by key with their Mentions, and a field stops lacking once an Edit sets it', async () => {
  const { id, candidate } = await acceptedInitiative()
  const { candidate: unresolved } = await acceptedCandidate({ verdict: 'unresolved' })

  const [byKey] = await findInitiatives(db, { entity: ENTITY, key: candidate.key })
  assert.equal(byKey.id, id)
  assert.deepEqual(
    byKey.candidates.map((c) => [c.key, c.mentions.map((m) => m.url)]),
    [[candidate.key, PAGE]]
  )
  assert.deepEqual(await findInitiatives(db, { entity: ENTITY, key: unresolved.key }), [])

  const { id: runId } = await run()
  const [edit] = await proposeEdits(db, { runId, edits: [enrichment(id, { target_on: '2028-12-31' })] })
  assert.ok(!(await found(id)).lacking.includes('target_on'))
  assert.equal(await found(id, { lacking: ['target_on'] }), undefined)
  assert.ok(await found(id, { lacking: ['description'] }))

  await decideEdits(db, { ids: [edit.id], decision: 'reject', by: 'Tester' })
  assert.ok((await found(id, { lacking: ['target_on'] })).lacking.includes('target_on'))

  await assert.rejects(findInitiatives(db, { entity: ENTITY, lacking: ['starts_on'] }), /"starts_on" is not a field enrichment sets/)
})

test('an Edit says an Initiative targets a Provision, with its sources; the Initiative then lists it', async () => {
  const { id } = await acceptedInitiative()
  const provisionId = await provision()
  const { id: runId } = await run()

  const { sources, ...unsourced } = targeting(id, provisionId)
  await assert.rejects(proposeEdits(db, { runId, edits: [unsourced] }), /No source for "initiative_id"/)
  await assert.rejects(
    proposeEdits(db, { runId, edits: [targeting(id, provisionId, 'improves')] }),
    /gov_initiative_provisions_effect_check/
  )

  const [edit] = await proposeEdits(db, { runId, edits: [targeting(id, provisionId)] })
  // Waiting for review: no target yet, and none is asked for any more.
  let listed = await found(id)
  assert.deepEqual([listed.targets, listed.lacking.includes('targets')], [[], false])

  const [applied] = await approveAndApply([edit])
  listed = await found(id)
  assert.deepEqual(
    listed.targets.map((t) => [t.id, t.provision_id, t.title, t.effect]),
    [[applied.target_id, provisionId, 'Linea M1', 'changes']]
  )
  assert.ok(!listed.lacking.includes('targets'))

  // The same Provision twice is refused when proposed.
  await assert.rejects(proposeEdits(db, { runId, edits: [targeting(id, provisionId, 'creates')] }), /gov_initiative_provisions_unique/)
  // A wrong effect is corrected with an update of the row.
  const [fix] = await proposeEdits(db, {
    runId,
    edits: [
      {
        operation: 'update',
        target_table: 'gov_initiative_provisions',
        target_id: applied.target_id,
        class: 'target',
        confidence: 0.9,
        payload: { effect: 'creates' },
        sources: { effect: PAGE },
      },
    ],
  })
  await approveAndApply([fix])
  assert.equal((await found(id)).targets[0].effect, 'creates')
})

test('an Initiative that targets nothing is left so with a reason, while it targets nothing', async () => {
  const { id } = await acceptedInitiative()
  const { id: runId } = await run()
  const reason = 'Lo stadio è dei club: nessuna Provision del Comune.'

  await approveAndApply(await proposeEdits(db, { runId, edits: [enrichment(id, {}, { left_empty: { targets: reason } })] }))
  const listed = await found(id)
  assert.equal(listed.left_empty.targets, reason)
  assert.ok(!listed.lacking.includes('targets'))

  await approveAndApply(await proposeEdits(db, { runId, edits: [targeting(id, await provision())] }))
  assert.deepEqual((await found(id)).left_empty, {})
  await assert.rejects(
    proposeEdits(db, { runId, edits: [enrichment(id, {}, { left_empty: { targets: reason } })] }),
    /"targets" is not empty/
  )
})

test('a policy area narrows the list to Initiatives targeting a Provision under that Category, or targeting none yet', async () => {
  const categoryId = async (path) => (await findCategories(db)).find((c) => c.path === path).id
  const [inside, outside, untargeted] = [await acceptedInitiative(), await acceptedInitiative(), await acceptedInitiative()]
  const { id: runId } = await run()
  await approveAndApply(
    await proposeEdits(db, {
      runId,
      edits: [
        targeting(inside.id, await provision({ category_id: await categoryId(`${TRAFFIC} > Access Restrictions`) })),
        targeting(outside.id, await provision({ category_id: await categoryId('Transport and Infrastructure > Public Transport') })),
      ],
    })
  )

  const listed = (await findInitiatives(db, { entity: ENTITY, category: TRAFFIC })).map((i) => i.id)
  assert.ok(listed.includes(inside.id) && listed.includes(untargeted.id))
  assert.ok(!listed.includes(outside.id))
})

test('a merge Edit folds one Initiative into another with its targets, its Changes and its Candidate', async () => {
  const [stays, goes] = [await acceptedInitiative(), await acceptedInitiative()]
  const [shared, own] = [await provision(), await provision()]
  const { id: runId } = await run('review')
  await approveAndApply(
    await proposeEdits(db, {
      runId,
      edits: [targeting(stays.id, shared), targeting(goes.id, shared), targeting(goes.id, own, 'creates')],
    })
  )
  await db.query(
    `INSERT INTO gov_changes (target_type, target_id, initiative_id, description)
     VALUES ('initiative', $1, NULL, $2), ('provision', $3, $1, $2)`,
    [goes.id, TAG, own]
  )

  const [merge] = await proposeEdits(db, {
    runId,
    edits: [{ operation: 'merge', target_table: 'gov_initiatives', target_id: stays.id, merge_source_id: goes.id, class: 'identity', confidence: 0.9 }],
  })
  await approveAndApply([merge])

  assert.equal(await initiative(goes.id), undefined)
  assert.deepEqual(
    (await found(stays.id)).targets.map((t) => [t.provision_id, t.effect]).sort(),
    [[shared, 'changes'], [own, 'creates']].sort()
  )
  const { rows: changes } = await db.query(
    `SELECT target_type, target_id, initiative_id FROM gov_changes WHERE description = $1 ORDER BY target_type`,
    [TAG]
  )
  assert.deepEqual(changes, [
    { target_type: 'initiative', target_id: stays.id, initiative_id: null },
    { target_type: 'provision', target_id: own, initiative_id: stays.id },
  ])
  assert.equal((await rowOf('gov_pipeline_candidates', goes.candidate.id)).initiative_id, stays.id)
})

test('a status Edit moves an Initiative along, within the statuses an Initiative has', async () => {
  const { id } = await acceptedInitiative()
  const { id: runId } = await run('review')
  const status = (value) => ({
    operation: 'status',
    target_table: 'gov_initiatives',
    target_id: id,
    class: 'identity',
    confidence: 0.9,
    payload: { status: value },
  })

  await assert.rejects(proposeEdits(db, { runId, edits: [status('ended')] }), /gov_initiatives_status_check/)
  await approveAndApply(await proposeEdits(db, { runId, edits: [status('dropped')] }))
  assert.equal((await initiative(id)).status, 'dropped')
})

test('the Administration in office on a day is found; on a handover day it is the incoming one', async () => {
  const administrations = await findAdministrations(db, { entity: ENTITY })
  assert.ok(administrations.length > 1)
  assert.deepEqual(
    administrations.map((a) => a.term_start),
    administrations.map((a) => a.term_start).sort()
  )

  const incoming = administrations.at(-1)
  const outgoing = administrations.at(-2)
  const inOffice = async (on) => (await findAdministrations(db, { entity: ENTITY, on })).map((a) => a.id)
  assert.deepEqual(await inOffice(incoming.term_start), [incoming.id])
  assert.deepEqual(await inOffice(outgoing.term_start), [outgoing.id])
  assert.deepEqual(await inOffice('1900-01-01'), [])
})
