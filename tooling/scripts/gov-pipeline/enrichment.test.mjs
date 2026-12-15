/**
 * What enrichment asks of the pipeline: which accepted Provisions lack a field,
 * the Categories to choose from, and Edits that carry their sources.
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
  findProvisions,
  findCategories,
} from './pipeline.mjs'

const ENTITY = 'Comune di Milano'
const TAG = `e${randomUUID().slice(0, 8)}`
const RUN_BY = `test:${TAG}`
// The tree in git: tooling/scripts/categories/tree.mjs
const ROOT = 'Transport and Infrastructure'
const TRAFFIC = `${ROOT} > Traffic Management`
const ACCESS = `${TRAFFIC} > Access Restrictions`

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
    await db.query(`DELETE FROM gov_pipeline_runs WHERE run_by = $1`, [RUN_BY])
    await db.query(`DELETE FROM gov_pipeline_candidates WHERE key LIKE $1`, [`${TAG}-%`])
  } finally {
    await db.end()
  }
})

const run = (request = 'enrich') => startRun(db, { entity: ENTITY, request, runBy: RUN_BY })
const provision = async (id) => (await db.query(`SELECT * FROM gov_provisions WHERE id = $1`, [id])).rows[0]
const categoryId = async (path) => (await findCategories(db)).find((c) => c.path === path).id

async function approveAndApply(edits) {
  const ids = edits.map((e) => e.id)
  await decideEdits(db, { ids, decision: 'approve', by: 'Tester' })
  return applyEdits(db, { ids })
}

// An accepted Provision as the inventory leaves it: identity only, written by
// an applied create Edit. Returns its id and its Candidate.
async function acceptedProvision(fields = {}) {
  const { id: runId } = await run('vet')
  const [candidate] = await recordCandidates(db, {
    runId,
    candidates: [
      {
        key: key('zone-30'),
        title: 'Zone 30',
        verdict: 'new',
        tagline: 'Strade con limite a 30 km/h',
        status: 'active',
        mentions: [
          { wording: 'Zone 30', url: 'https://example.org/servizi/zone-30', seen_on: '2026-12-08', context: 'Istituite nel 2019.' },
        ],
        ...fields,
      },
    ],
  })
  const [edit] = await proposeEdits(db, {
    runId,
    edits: [{ operation: 'create', candidate_id: candidate.id, class: 'identity', confidence: 1 }],
  })
  const [applied] = await approveAndApply([edit])
  return { id: applied.target_id, candidate }
}

// The update Edit an enrichment proposes.
const enrichment = (id, fields = {}) => ({
  operation: 'update',
  target_id: id,
  class: 'enrichment',
  confidence: 0.8,
  ...fields,
})

test('enriching a Provision ends with a pending Edit carrying its fields and their URLs; applying it changes exactly those fields', async () => {
  const { id } = await acceptedProvision({ status: 'ended' })
  const before = await provision(id)
  const traffic = await categoryId(TRAFFIC)
  const payload = {
    starts_on: '2019-03-01',
    ends_on: '2024-06-30',
    category_id: traffic,
    description: 'Strade con limite a *30 km/h*.',
  }
  const sources = {
    starts_on: ['https://example.org/servizi/zone-30', 'https://example.org/delibera-2019'],
    ends_on: ['https://example.org/delibera-2024'],
    category_id: ['https://example.org/servizi/zone-30'],
    description: ['https://example.org/servizi/zone-30'],
  }

  const { id: runId } = await run()
  const [edit] = await proposeEdits(db, { runId, edits: [enrichment(id, { payload, sources })] })

  const [pending] = await listPendingEdits(db, { runId })
  assert.equal(pending.id, edit.id)
  assert.equal(pending.operation, 'update')
  assert.deepEqual(pending.payload, payload)
  assert.deepEqual(pending.sources, sources)
  assert.deepEqual(pending.current, { starts_on: null, ends_on: null, category_id: null, description: null })
  assert.deepEqual(await provision(id), before)

  const [applied] = await approveAndApply([edit])

  assert.deepEqual(applied.sources, sources)
  const { starts_on, ends_on, category_id, description, updated_at, ...untouched } = await provision(id)
  assert.deepEqual(
    [starts_on.toLocaleDateString('sv'), ends_on.toLocaleDateString('sv'), category_id, description],
    ['2019-03-01', '2024-06-30', traffic, 'Strade con limite a *30 km/h*.']
  )
  const { starts_on: _s, ends_on: _e, category_id: _c, description: _d, updated_at: _u, ...was } = before
  assert.deepEqual(untouched, was)
})

test('an Edit that gives sources gives one for every field it writes, and for nothing else', async () => {
  const { id } = await acceptedProvision()
  const { id: runId } = await run()
  const propose = (fields) => proposeEdits(db, { runId, edits: [enrichment(id, fields)] })
  const payload = { starts_on: '2019-03-01', description: 'Strade a 30 km/h.' }
  const url = ['https://example.org/zone-30']

  await assert.rejects(propose({ payload, sources: { starts_on: url } }), /No source for "description"/)
  await assert.rejects(
    propose({ payload, sources: { starts_on: url, description: url, ends_on: url } }),
    /sources names "ends_on", which the payload does not write/
  )
  for (const bad of [[], 'the service page', ['zone-30.html'], [url[0], 'memory']]) {
    await assert.rejects(
      propose({ payload, sources: { starts_on: url, description: bad } }),
      /The source of "description" is a list of URLs or "TO VERIFY"/
    )
  }
  assert.deepEqual(await listPendingEdits(db, { runId }), [])
})

test('a value recalled from memory is marked TO VERIFY and holds the confidence of its Edit down', async () => {
  const { id } = await acceptedProvision()
  const { id: runId } = await run()
  const recalled = {
    payload: { starts_on: '2019-03-01', description: 'Strade a 30 km/h.' },
    sources: { starts_on: 'TO VERIFY', description: ['https://example.org/zone-30'] },
  }

  await assert.rejects(
    proposeEdits(db, { runId, edits: [enrichment(id, { ...recalled, confidence: 0.8 })] }),
    /"starts_on" is TO VERIFY: the Edit's confidence can be 0.5 at most/
  )
  const [edit] = await proposeEdits(db, { runId, edits: [enrichment(id, { ...recalled, confidence: 0.5 })] })
  assert.equal(edit.sources.starts_on, 'TO VERIFY')
})

test('a Provision is found by key with what it lacks and the Mentions stored for its Candidate', async () => {
  const { id, candidate } = await acceptedProvision()

  const found = await findProvisions(db, { entity: ENTITY, key: candidate.key })

  assert.equal(found.length, 1)
  const [row] = found
  assert.deepEqual(
    [row.id, row.title, row.slug, row.status, row.starts_on, row.category],
    [id, 'Zone 30', candidate.key, 'active', null, null]
  )
  assert.deepEqual(row.lacking, ['starts_on', 'category_id', 'description'])
  assert.deepEqual(
    row.candidates.map((c) => [c.key, c.mentions.map((m) => [m.wording, m.url, m.context])]),
    [[candidate.key, [['Zone 30', 'https://example.org/servizi/zone-30', 'Istituite nel 2019.']]]]
  )
})

test('only accepted Provisions lacking a field are listed, and a field stops lacking once an Edit sets it', async () => {
  const { id, candidate } = await acceptedProvision()
  const lackingOf = async (options) =>
    (await findProvisions(db, { entity: ENTITY, ...options })).find((p) => p.id === id)?.lacking

  assert.deepEqual(await lackingOf({ lacking: 'any' }), ['starts_on', 'category_id', 'description'])
  assert.deepEqual(await lackingOf({ lacking: ['description'] }), ['starts_on', 'category_id', 'description'])
  assert.equal(await lackingOf({ lacking: ['ends_on'] }), undefined)
  await assert.rejects(findProvisions(db, { entity: ENTITY, lacking: ['title'] }), /"title" is not a field enrichment sets/)

  // A seeded Provision no Candidate points at was never accepted by the pipeline.
  const listed = await findProvisions(db, { entity: ENTITY, lacking: 'any' })
  const { rows: seeded } = await db.query(
    `SELECT id FROM gov_provisions p WHERE NOT EXISTS (SELECT 1 FROM gov_pipeline_candidates c WHERE c.provision_id = p.id)`
  )
  assert.ok(seeded.length > 0)
  assert.deepEqual(listed.filter((p) => seeded.some((s) => s.id === p.id)), [])

  // Pending: the fields it sets are spoken for.
  const { id: runId } = await run()
  const url = ['https://example.org/zone-30']
  const [first] = await proposeEdits(db, {
    runId,
    edits: [
      enrichment(id, {
        payload: { starts_on: '2019-03-01', description: 'Strade a 30 km/h.' },
        sources: { starts_on: url, description: url },
      }),
    ],
  })
  assert.deepEqual(await lackingOf({ lacking: 'any' }), ['category_id'])
  assert.equal(await lackingOf({ lacking: ['description'] }), undefined)

  // Applied, with the Category too: nothing left to do.
  const [second] = await proposeEdits(db, {
    runId,
    edits: [enrichment(id, { payload: { category_id: await categoryId(TRAFFIC) }, sources: { category_id: url } })],
  })
  await approveAndApply([first, second])
  assert.equal(await lackingOf({ lacking: 'any' }), undefined)
  const [done] = await findProvisions(db, { entity: ENTITY, key: candidate.key })
  assert.deepEqual([done.lacking, done.starts_on, done.category], [[], '2019-03-01', TRAFFIC])
})

test('a field left empty with a reason stops lacking, unless the Edit is rejected or the field gets a value', async () => {
  const { id, candidate } = await acceptedProvision()
  const found = async () => (await findProvisions(db, { entity: ENTITY, key: candidate.key }))[0]
  const { id: runId } = await run()
  const url = ['https://example.org/zone-30']
  const reason = 'No page read gives the day the first zone opened.'

  // Rejected: as if it had never been proposed.
  const [refused] = await proposeEdits(db, { runId, edits: [enrichment(id, { left_empty: { starts_on: reason } })] })
  assert.deepEqual(refused.payload, {})
  assert.deepEqual((await found()).lacking, ['category_id', 'description'])
  await decideEdits(db, { ids: [refused.id], decision: 'reject', by: 'Tester' })
  assert.deepEqual((await found()).lacking, ['starts_on', 'category_id', 'description'])
  assert.deepEqual((await found()).left_empty, {})

  // Applied, next to a field it does set: the Provision keeps the reason.
  const [edit] = await proposeEdits(db, {
    runId,
    edits: [
      enrichment(id, {
        payload: { description: 'Strade a 30 km/h.' },
        sources: { description: url },
        left_empty: { starts_on: reason },
      }),
    ],
  })
  await approveAndApply([edit])
  const after = await found()
  assert.deepEqual([after.lacking, after.left_empty, after.starts_on], [['category_id'], { starts_on: reason }, null])
  assert.equal(
    (await findProvisions(db, { entity: ENTITY, lacking: ['starts_on'] })).some((p) => p.id === id),
    false
  )

  // A source turns up later: the value replaces the reason.
  await approveAndApply(
    await proposeEdits(db, {
      runId,
      edits: [enrichment(id, { payload: { starts_on: '2019-03-01' }, sources: { starts_on: url } })],
    })
  )
  assert.deepEqual((await found()).left_empty, {})
})

test('a field is left empty only by an update, with a reason, when enrichment sets it and it is empty and not written', async () => {
  const { id } = await acceptedProvision()
  const { id: runId } = await run()
  const url = ['https://example.org/zone-30']
  const propose = (fields) => proposeEdits(db, { runId, edits: [enrichment(id, fields)] })

  await assert.rejects(propose({ left_empty: { title: 'No title.' } }), /"title" cannot be left empty/)
  await assert.rejects(propose({ left_empty: { starts_on: ' ' } }), /"starts_on" is left empty without a reason/)
  await assert.rejects(
    propose({ payload: { starts_on: '2019-03-01' }, sources: { starts_on: url }, left_empty: { starts_on: 'None.' } }),
    /"starts_on" is both written and left empty/
  )
  await assert.rejects(
    propose({ operation: 'status', payload: { status: 'ended' }, left_empty: { ends_on: 'None.' } }),
    /Only an update Edit leaves fields empty/
  )
  await approveAndApply(await propose({ payload: { starts_on: '2019-03-01' }, sources: { starts_on: url } }))
  await assert.rejects(propose({ left_empty: { starts_on: 'None.' } }), /"starts_on" is not empty/)
  assert.deepEqual(await listPendingEdits(db, { runId }), [])
})

test('which dates a Provision lacks follows its status', async () => {
  const lackingWith = async (status) => {
    const { candidate } = await acceptedProvision({ status })
    const [row] = await findProvisions(db, { entity: ENTITY, key: candidate.key })
    return row.lacking.filter((f) => f.endsWith('_on'))
  }
  assert.deepEqual(await lackingWith('planned'), [])
  assert.deepEqual(await lackingWith('active'), ['starts_on'])
  assert.deepEqual(await lackingWith('ended'), ['starts_on', 'ends_on'])
})

test('a policy area narrows the list to Provisions under that Category or with none yet', async () => {
  const inside = await acceptedProvision()
  const outside = await acceptedProvision()
  const unplaced = await acceptedProvision()
  const { id: runId } = await run()
  const url = ['https://example.org/zone-30']
  const place = async (id, path) =>
    enrichment(id, { payload: { category_id: await categoryId(path) }, sources: { category_id: url } })
  await approveAndApply(
    await proposeEdits(db, {
      runId,
      edits: [await place(inside.id, ACCESS), await place(outside.id, `${ROOT} > Parking`)],
    })
  )
  const ours = [inside.id, outside.id, unplaced.id]
  const listed = async (category) =>
    (await findProvisions(db, { entity: ENTITY, lacking: 'any', category }))
      .filter((p) => ours.includes(p.id))
      .map((p) => p.id)
      .sort()

  assert.deepEqual(await listed('Traffic Management'), [inside.id, unplaced.id].sort())
  assert.deepEqual(await listed(TRAFFIC.toLowerCase()), [inside.id, unplaced.id].sort())
  assert.deepEqual(await listed(await categoryId(ROOT)), ours.slice().sort())
  await assert.rejects(listed('Housing on the Moon'), /"Housing on the Moon" names 0 Categories/)
})

test('Categories are listed with their path, and by words in it', async () => {
  const all = await findCategories(db)
  const access = all.find((c) => c.path === ACCESS)
  assert.deepEqual([access.title, access.key], ['Access Restrictions', 'access-restrictions'])
  assert.equal(access.parent_id, all.find((c) => c.path === TRAFFIC).id)
  assert.match(access.description, /low emission zones/)

  assert.deepEqual(
    (await findCategories(db, { text: 'traffic management' })).map((c) => c.path),
    [TRAFFIC, ACCESS, `${TRAFFIC} > Road Safety`, `${TRAFFIC} > Traffic Control and Information`]
  )
})
