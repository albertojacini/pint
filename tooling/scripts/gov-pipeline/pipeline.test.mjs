/**
 * Runs against the local database, freshly seeded (`pnpm db:reset`).
 * Every test works on its own Run with keys no seed uses, and everything the
 * file wrote is removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { resolveTarget, connect } from './target.mjs'
import {
  startRun,
  recordCandidates,
  recordMentions,
  findCandidates,
  proposeEdits,
  listPendingEdits,
  decideEdits,
  applyEdits,
} from './pipeline.mjs'

const ENTITY = 'Comune di Milano'
// Seeded too. Only the test of applying by Entity gives it Edits.
const OTHER_ENTITY = 'Zona 1'
const TAG = `t${randomUUID().slice(0, 8)}`
const RUN_BY = `test:${TAG}`

let db
let n = 0
// A key (and so a slug) unique to this test file's run.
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

// The page a test's update Edit says its values were read at.
const PAGE = ['https://example.org/zone-30']

const run = (request = 'sweep') => startRun(db, { entity: ENTITY, request, scope: 'transport', runBy: RUN_BY })

const provision = async (id) => (await db.query(`SELECT * FROM gov_provisions WHERE id = $1`, [id])).rows[0]
const provisionsWithSlug = async (slug) =>
  (await db.query(`SELECT * FROM gov_provisions WHERE slug = $1`, [slug])).rows
const candidateByKey = async (k) =>
  (await db.query(`SELECT * FROM gov_pipeline_candidates WHERE key = $1`, [k])).rows[0]

// A Candidate judged to be a new Provision, and the Run it was found in.
async function acceptedCandidate(fields = {}) {
  const { id: runId } = await run()
  const [candidate] = await recordCandidates(db, {
    runId,
    candidates: [
      {
        key: key('zone-30'),
        title: 'Zone 30',
        verdict: 'new',
        reason: 'Listed as its own service',
        tagline: 'Strade con limite a 30 km/h',
        status: 'active',
        ...fields,
      },
    ],
  })
  return { runId, candidate }
}

test('an approved create Edit, once applied, becomes a Provision linked from its Edit and its Candidate', async () => {
  const { runId, candidate } = await acceptedCandidate()

  const [edit] = await proposeEdits(db, {
    runId,
    edits: [{ operation: 'create', candidate_id: candidate.id, class: 'identity', confidence: 0.9 }],
  })
  assert.equal(edit.state, 'pending')
  assert.equal(edit.target_table, 'gov_provisions')
  assert.equal(edit.target_id, null)

  await decideEdits(db, { ids: [edit.id], decision: 'approve', by: 'Tester' })
  const [applied] = await applyEdits(db, { ids: [edit.id] })

  assert.equal(applied.state, 'applied')
  assert.ok(applied.applied_at)
  assert.equal(applied.decided_by, 'Tester')

  const row = await provision(applied.target_id)
  assert.equal(row.title, 'Zone 30')
  assert.equal(row.slug, candidate.key)
  assert.equal(row.tagline, 'Strade con limite a 30 km/h')
  assert.equal(row.status, 'active')
  assert.equal(row.entity_id, candidate.entity_id)

  assert.equal((await candidateByKey(candidate.key)).provision_id, row.id)
})

// A Provision written the only way there is: create Edit, approved, applied.
async function appliedProvision(fields = {}) {
  const { runId, candidate } = await acceptedCandidate(fields)
  const [edit] = await proposeEdits(db, {
    runId,
    edits: [{ operation: 'create', candidate_id: candidate.id, class: 'identity', confidence: 1 }],
  })
  await decideEdits(db, { ids: [edit.id], decision: 'approve', by: 'Tester' })
  const [applied] = await applyEdits(db, { ids: [edit.id] })
  return { runId, candidate, id: applied.target_id }
}

test('a rejected Edit writes nothing', async () => {
  const { runId, candidate } = await acceptedCandidate()
  const [edit] = await proposeEdits(db, {
    runId,
    edits: [{ operation: 'create', candidate_id: candidate.id, class: 'identity', confidence: 0.4 }],
  })

  const [rejected] = await decideEdits(db, { ids: [edit.id], decision: 'reject', by: 'Tester' })
  assert.equal(rejected.state, 'rejected')

  assert.deepEqual(await applyEdits(db, { runId }), [])
  await assert.rejects(applyEdits(db, { ids: [edit.id] }), /not approved/)
  assert.deepEqual(await provisionsWithSlug(candidate.key), [])
  assert.equal((await candidateByKey(candidate.key)).provision_id, null)
})

test('a pending Edit is not applied either', async () => {
  const { runId, candidate } = await acceptedCandidate()
  await proposeEdits(db, {
    runId,
    edits: [{ operation: 'create', candidate_id: candidate.id, class: 'identity', confidence: 0.4 }],
  })
  assert.deepEqual(await applyEdits(db, { runId }), [])
  assert.deepEqual(await provisionsWithSlug(candidate.key), [])
})

test('an Edit with an unknown column is refused, and nothing of its batch is stored', async () => {
  const { runId, candidate } = await acceptedCandidate()
  await assert.rejects(
    proposeEdits(db, {
      runId,
      edits: [
        { operation: 'create', candidate_id: candidate.id, class: 'identity', confidence: 0.9 },
        {
          operation: 'create',
          class: 'identity',
          confidence: 0.9,
          payload: { entity_id: candidate.entity_id, title: 'X', slug: key('x'), colour: 'red' },
        },
      ],
    }),
    /Unknown column "colour" on gov_provisions/
  )
  assert.deepEqual(await listPendingEdits(db, { runId }), [])
})

test('an Edit may not set a column the database fills in', async () => {
  const { runId, candidate } = await acceptedCandidate()
  await assert.rejects(
    proposeEdits(db, {
      runId,
      edits: [
        {
          operation: 'create',
          candidate_id: candidate.id,
          class: 'identity',
          confidence: 0.9,
          payload: { created_at: '2020-01-01' },
        },
      ],
    }),
    /Unknown column "created_at"/
  )
})

test('an Edit the table would refuse is refused when proposed, not when applied', async () => {
  const { runId, candidate } = await acceptedCandidate({ status: 'thriving' })
  await assert.rejects(
    proposeEdits(db, {
      runId,
      edits: [{ operation: 'create', candidate_id: candidate.id, class: 'identity', confidence: 0.9 }],
    }),
    /gov_provisions_status_check/
  )
  assert.deepEqual(await listPendingEdits(db, { runId }), [])
  assert.deepEqual(await provisionsWithSlug(candidate.key), [])
})

test('only the product tables the pipeline knows can be written', async () => {
  const { runId } = await acceptedCandidate()
  await assert.rejects(
    proposeEdits(db, {
      runId,
      edits: [{ operation: 'create', target_table: 'gov_entities', class: 'identity', confidence: 1, payload: { name: 'X' } }],
    }),
    /gov_entities is not a table Edits can write/
  )
})

test('only an accepted Candidate, with no row yet, can be created', async () => {
  const { runId, candidate } = await acceptedCandidate({ verdict: 'not-a-provision' })
  const edit = { operation: 'create', class: 'identity', confidence: 1 }
  await assert.rejects(
    proposeEdits(db, { runId, edits: [{ ...edit, candidate_id: candidate.id }] }),
    /its verdict is not-a-provision/
  )

  const done = await appliedProvision()
  await assert.rejects(
    proposeEdits(db, { runId: done.runId, edits: [{ ...edit, candidate_id: done.candidate.id }] }),
    /already has a row/
  )
})

test('app users see nothing of the pipeline tables', async () => {
  await acceptedCandidate()
  for (const role of ['anon', 'authenticated']) {
    await db.query('BEGIN')
    await db.query(`SET LOCAL ROLE ${role}`)
    for (const table of ['runs', 'candidates', 'mentions', 'edits']) {
      const { rows } = await db.query(`SELECT count(*)::int AS n FROM gov_pipeline_${table}`)
      assert.equal(rows[0].n, 0, `${role} reads gov_pipeline_${table}`)
    }
    await db.query('ROLLBACK')
  }
})

test('a create Edit for a slug the Entity already uses is refused', async () => {
  const { runId, candidate } = await appliedProvision()
  await assert.rejects(
    proposeEdits(db, {
      runId,
      edits: [
        {
          operation: 'create',
          class: 'identity',
          confidence: 1,
          payload: { entity_id: candidate.entity_id, title: 'Again', slug: candidate.key },
        },
      ],
    }),
    /already has a row with slug/
  )
})

test('pending Edits are listed least confident first, each with its Candidate', async () => {
  const { runId, candidate: sure } = await acceptedCandidate()
  const [unsure] = await recordCandidates(db, {
    runId,
    candidates: [{ key: key('ztl'), title: 'Zone a traffico limitato', verdict: 'new', status: 'active' }],
  })
  await proposeEdits(db, {
    runId,
    edits: [
      { operation: 'create', candidate_id: sure.id, class: 'identity', confidence: 0.95 },
      { operation: 'create', candidate_id: unsure.id, class: 'identity', confidence: 0.3 },
    ],
  })

  const pending = await listPendingEdits(db, { runId })

  assert.deepEqual(
    pending.map((e) => [e.candidate.title, e.confidence, e.state]),
    [
      ['Zone a traffico limitato', 0.3, 'pending'],
      ['Zone 30', 0.95, 'pending'],
    ]
  )
  assert.equal(pending[0].payload.slug, unsure.key)
  assert.equal(pending[0].current, null)
})

test("all of a Run's pending Edits can be approved and applied at once", async () => {
  const { runId, candidate: a } = await acceptedCandidate()
  const [b] = await recordCandidates(db, {
    runId,
    candidates: [{ key: key('ztl'), title: 'Zone a traffico limitato', verdict: 'new', status: 'active' }],
  })
  await proposeEdits(db, {
    runId,
    edits: [a, b].map((c) => ({ operation: 'create', candidate_id: c.id, class: 'identity', confidence: 0.9 })),
  })

  const approved = await decideEdits(db, { runId, decision: 'approve', by: 'Tester' })
  const applied = await applyEdits(db, { runId })

  assert.equal(approved.length, 2)
  assert.equal(applied.length, 2)
  assert.equal((await provisionsWithSlug(a.key)).length, 1)
  assert.equal((await provisionsWithSlug(b.key)).length, 1)
  assert.deepEqual(await listPendingEdits(db, { runId }), [])
})

test('an Edit is decided once and applied once', async () => {
  const { runId, candidate } = await acceptedCandidate()
  const [edit] = await proposeEdits(db, {
    runId,
    edits: [{ operation: 'create', candidate_id: candidate.id, class: 'identity', confidence: 0.9 }],
  })
  await decideEdits(db, { ids: [edit.id], decision: 'approve', by: 'Tester' })
  await assert.rejects(decideEdits(db, { ids: [edit.id], decision: 'reject', by: 'Tester' }), /not pending/)

  await applyEdits(db, { ids: [edit.id] })
  await assert.rejects(applyEdits(db, { ids: [edit.id] }), /not approved/)
  assert.equal((await provisionsWithSlug(candidate.key)).length, 1)
})

test('an update Edit sets only the fields in its payload, and review shows what they replace', async () => {
  const { runId, id } = await appliedProvision()
  const [edit] = await proposeEdits(db, {
    runId,
    edits: [
      {
        operation: 'update',
        target_id: id,
        class: 'dates',
        confidence: 0.7,
        payload: { starts_on: '2019-03-01', description: 'Strade a 30 km/h.' },
        sources: { starts_on: PAGE, description: PAGE },
      },
    ],
  })

  const [pending] = await listPendingEdits(db, { runId })
  assert.deepEqual(pending.current, { starts_on: null, description: null })

  await decideEdits(db, { ids: [edit.id], decision: 'approve', by: 'Tester' })
  const [applied] = await applyEdits(db, { ids: [edit.id] })

  assert.equal(applied.target_id, id)
  const row = await provision(id)
  assert.equal(row.description, 'Strade a 30 km/h.')
  assert.equal(row.starts_on.getFullYear(), 2019)
  assert.equal(row.title, 'Zone 30')
  assert.equal(row.tagline, 'Strade con limite a 30 km/h')
})

test("a Run's approved Edits are applied in the order they were proposed", async () => {
  const { runId, id } = await appliedProvision()
  const taglines = ['uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto']
  const proposed = await proposeEdits(db, {
    runId,
    edits: taglines.map((tagline) => ({
      operation: 'update',
      target_id: id,
      class: 'identity',
      confidence: 0.9,
      payload: { tagline },
      sources: { tagline: PAGE },
    })),
  })
  assert.deepEqual(proposed.map((e) => e.payload.tagline), taglines)
  // Equally confident, so review lists them as proposed too.
  assert.deepEqual((await listPendingEdits(db, { runId })).map((e) => e.payload.tagline), taglines)

  await decideEdits(db, { runId, decision: 'approve', by: 'Tester' })
  const applied = await applyEdits(db, { runId })

  assert.deepEqual(applied.map((e) => e.payload.tagline), taglines)
  assert.equal((await provision(id)).tagline, 'otto')
})

test('Edits named out of order are still applied in the order they were proposed', async () => {
  const { runId, id } = await appliedProvision()
  const [first, second] = await proposeEdits(db, {
    runId,
    edits: ['prima', 'dopo'].map((tagline) => ({
      operation: 'update',
      target_id: id,
      class: 'identity',
      confidence: 0.9,
      payload: { tagline },
      sources: { tagline: PAGE },
    })),
  })
  await decideEdits(db, { runId, decision: 'approve', by: 'Tester' })

  const applied = await applyEdits(db, { ids: [second.id, first.id] })

  assert.deepEqual(applied.map((e) => e.id), [first.id, second.id])
  assert.equal((await provision(id)).tagline, 'dopo')
})

test('applying needs a scope: Edits named, a Run or an Entity', async () => {
  // One approved Edit for each of two Entities.
  const approvedCreate = async (entity) => {
    const { id: runId } = await startRun(db, { entity, request: 'vet', runBy: RUN_BY })
    const [candidate] = await recordCandidates(db, {
      runId,
      candidates: [{ key: key('zone-30'), title: 'Zone 30', verdict: 'new', status: 'active' }],
    })
    const [edit] = await proposeEdits(db, {
      runId,
      edits: [{ operation: 'create', candidate_id: candidate.id, class: 'identity', confidence: 0.9 }],
    })
    await decideEdits(db, { ids: [edit.id], decision: 'approve', by: 'Tester' })
    return { edit, slug: candidate.key }
  }
  const milano = await approvedCreate(ENTITY)
  const zona = await approvedCreate(OTHER_ENTITY)

  await assert.rejects(applyEdits(db, {}), /applyEdits needs ids, runId or entity/)
  await assert.rejects(applyEdits(db), /applyEdits needs ids, runId or entity/)
  assert.deepEqual(await provisionsWithSlug(milano.slug), [])
  assert.deepEqual(await provisionsWithSlug(zona.slug), [])

  const applied = await applyEdits(db, { entity: OTHER_ENTITY })
  assert.deepEqual(applied.map((e) => e.id), [zona.edit.id])
  assert.equal((await provisionsWithSlug(zona.slug)).length, 1)
  assert.deepEqual(await provisionsWithSlug(milano.slug), [])
})

test('an update Edit says where each of its values was read', async () => {
  const { runId, id } = await appliedProvision()
  const edit = { operation: 'update', target_id: id, class: 'identity', confidence: 0.9 }
  const payload = { tagline: 'Strade a 30 km/h', description: 'Strade a 30 km/h.' }

  await assert.rejects(proposeEdits(db, { runId, edits: [{ ...edit, payload }] }), /No source for "tagline"/)
  await assert.rejects(
    proposeEdits(db, { runId, edits: [{ ...edit, payload, sources: { tagline: PAGE } }] }),
    /No source for "description"/
  )
  // Recalled from memory: allowed, and it holds the confidence down.
  await assert.rejects(
    proposeEdits(db, { runId, edits: [{ ...edit, payload, sources: { tagline: PAGE, description: 'TO VERIFY' } }] }),
    /confidence can be 0.5 at most/
  )
  assert.deepEqual(await listPendingEdits(db, { runId }), [])
})

test('an update Edit needs an existing row and something to write', async () => {
  const { runId, id } = await appliedProvision()
  const edit = { operation: 'update', class: 'dates', confidence: 0.7 }
  await assert.rejects(
    proposeEdits(db, { runId, edits: [{ ...edit, payload: { starts_on: '2019-03-01' } }] }),
    /update needs target_id/
  )
  await assert.rejects(
    proposeEdits(db, { runId, edits: [{ ...edit, target_id: randomUUID(), payload: { starts_on: '2019-03-01' } }] }),
    /No row .* in gov_provisions/
  )
  await assert.rejects(proposeEdits(db, { runId, edits: [{ ...edit, target_id: id }] }), /empty payload/)
})

test('a status Edit changes the status and nothing else', async () => {
  const { runId, id } = await appliedProvision()
  const edit = { operation: 'status', target_id: id, class: 'status', confidence: 0.8 }
  await assert.rejects(
    proposeEdits(db, { runId, edits: [{ ...edit, payload: { status: 'ended', title: 'Altro' } }] }),
    /status Edit writes only "status"/
  )

  const [proposed] = await proposeEdits(db, { runId, edits: [{ ...edit, payload: { status: 'suspended' } }] })
  await decideEdits(db, { ids: [proposed.id], decision: 'approve', by: 'Tester' })
  await applyEdits(db, { ids: [proposed.id] })

  const row = await provision(id)
  assert.equal(row.status, 'suspended')
  assert.equal(row.title, 'Zone 30')
})

test('a merge Edit folds one Provision into another and re-points what referred to it', async () => {
  const kept = await appliedProvision({ title: 'Zone a traffico limitato' })
  const folded = await appliedProvision({ title: 'ZTL' })
  const child = await appliedProvision({ title: 'ZTL Isola' })
  const tagId = (await db.query(`SELECT id FROM tax_tags LIMIT 1`)).rows[0].id
  await db.query(`UPDATE gov_provisions SET parent_id = $1 WHERE id = $2`, [folded.id, child.id])
  // The same Tag on both: after the merge the kept Provision has it once.
  for (const id of [kept.id, folded.id]) {
    await db.query(
      `INSERT INTO tax_taggables (tag_id, taggable_type, taggable_id) VALUES ($1, 'provision', $2)`,
      [tagId, id]
    )
  }

  const [edit] = await proposeEdits(db, {
    runId: kept.runId,
    edits: [
      {
        operation: 'merge',
        target_id: kept.id,
        merge_source_id: folded.id,
        class: 'identity',
        confidence: 0.6,
        payload: { tagline: 'Aree con accesso limitato' },
      },
    ],
  })
  // Proposing tries the Edit out and leaves no trace of it.
  assert.ok(await provision(folded.id))

  await decideEdits(db, { ids: [edit.id], decision: 'approve', by: 'Tester' })
  await applyEdits(db, { ids: [edit.id] })

  assert.equal(await provision(folded.id), undefined)
  assert.equal((await provision(kept.id)).tagline, 'Aree con accesso limitato')
  assert.equal((await provision(child.id)).parent_id, kept.id)
  assert.equal((await candidateByKey(folded.candidate.key)).provision_id, kept.id)
  const tags = await db.query(
    `SELECT taggable_id FROM tax_taggables WHERE taggable_type = 'provision' AND taggable_id = ANY($1::uuid[])`,
    [[kept.id, folded.id]]
  )
  assert.deepEqual(tags.rows, [{ taggable_id: kept.id }])
  await db.query(`DELETE FROM tax_taggables WHERE taggable_id = $1`, [kept.id])
})

test('a merge Edit needs two different existing rows', async () => {
  const { runId, id } = await appliedProvision()
  const edit = { operation: 'merge', target_id: id, class: 'identity', confidence: 0.6 }
  await assert.rejects(proposeEdits(db, { runId, edits: [edit] }), /merge needs merge_source_id/)
  await assert.rejects(
    proposeEdits(db, { runId, edits: [{ ...edit, merge_source_id: id }] }),
    /cannot be merged into itself/
  )
  await assert.rejects(
    proposeEdits(db, { runId, edits: [{ ...edit, merge_source_id: randomUUID() }] }),
    /No row .* in gov_provisions/
  )
})

test('recording a known key updates the Candidate and keeps what was left out', async () => {
  const { runId, candidate } = await acceptedCandidate({
    names: ['Zona 30'],
    external_ids: { wikidata: 'Q123' },
    notes: 'Seen twice',
  })

  const [again] = await recordCandidates(db, {
    runId,
    candidates: [{ key: candidate.key, verdict: 'not-a-provision', reason: 'A parameter of the speed limits' }],
  })

  assert.equal(again.id, candidate.id)
  assert.equal(again.key, candidate.key)
  assert.equal(again.verdict, 'not-a-provision')
  assert.equal(again.reason, 'A parameter of the speed limits')
  assert.equal(again.title, 'Zone 30')
  assert.deepEqual(again.names, ['Zona 30'])
  assert.deepEqual(again.external_ids, { wikidata: 'Q123' })
  assert.equal(again.notes, 'Seen twice')
})

test('a Candidate is found by key, by title or name whatever the case, and by external id', async () => {
  const wikidata = `Q${TAG}`
  const { candidate } = await acceptedCandidate({
    title: `Zone 30 ${TAG}`,
    names: [`Città 30 ${TAG}`],
    external_ids: { wikidata },
    verdict: 'not-a-provision',
  })
  const found = async (criteria) =>
    (await findCandidates(db, { entity: ENTITY, ...criteria })).map((c) => c.id)

  assert.deepEqual(await found({ key: candidate.key }), [candidate.id])
  assert.deepEqual(await found({ text: `zone 30 ${TAG}` }), [candidate.id])
  assert.deepEqual(await found({ text: `  CITTÀ 30 ${TAG} ` }), [candidate.id])
  assert.deepEqual(await found({ externalId: { scheme: 'wikidata', value: wikidata } }), [candidate.id])
  assert.deepEqual(await found({ text: `nothing like it ${TAG}` }), [])
  assert.deepEqual(await found({ text: `zone 30 ${TAG}`, kind: 'initiative' }), [])
  assert.deepEqual(await found({ text: `nothing ${TAG}`, key: candidate.key }), [candidate.id])
  assert.ok((await found({})).includes(candidate.id))
})

test('the same wording at the same URL is stored once per Candidate', async () => {
  const { runId, candidate } = await acceptedCandidate()
  const mention = {
    key: candidate.key,
    wording: 'Zone 30',
    url: 'https://www.comune.milano.it/servizi/zone-30',
    seen_on: '2026-12-08',
    context: 'Nelle Zone 30 il limite è di 30 km/h.',
  }

  const first = await recordMentions(db, { runId, mentions: [mention, { ...mention, wording: 'Zona 30' }] })
  const second = await recordMentions(db, { runId: (await run('review')).id, mentions: [mention] })

  assert.deepEqual(
    first.map((m) => [m.candidate_id, m.wording, m.run_id]),
    [
      [candidate.id, 'Zone 30', runId],
      [candidate.id, 'Zona 30', runId],
    ]
  )
  assert.equal(first[0].context, 'Nelle Zone 30 il limite è di 30 km/h.')
  assert.deepEqual(second, [])
  const [found] = await findCandidates(db, { entity: ENTITY, key: candidate.key })
  assert.deepEqual(found.mentions.map((m) => m.wording).sort(), ['Zona 30', 'Zone 30'])
})

test('Candidates can be recorded together with their Mentions', async () => {
  const { runId, candidate } = await acceptedCandidate({
    mentions: [{ wording: 'Città 30', url: 'https://example.org/citta-30' }],
  })
  const [found] = await findCandidates(db, { entity: ENTITY, key: candidate.key })
  assert.deepEqual(
    found.mentions.map((m) => [m.wording, m.url, m.run_id]),
    [['Città 30', 'https://example.org/citta-30', runId]]
  )
})
