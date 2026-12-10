/**
 * The one-off migration of the Milano Inventory file into the pipeline tables.
 * The database tests run a small made-up Inventory against the local database,
 * freshly seeded (`pnpm db:reset`), and remove what they wrote at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { resolveTarget, connect } from '../target.mjs'
import { findEntity, findCandidates, listPendingEdits, applyEdits, dryRun } from '../pipeline.mjs'
import { inventoryRecords, migrateInventory } from './migrate.mjs'
import * as milano from './inventory.mjs'

const ENTITY = 'Comune di Milano'
const TAG = `m${randomUUID().slice(0, 8)}`
const BY = `test:${TAG}`

let db

before(async () => {
  db = await connect(resolveTarget({ prod: false }))
})

after(async () => {
  // finally: an open connection would keep the test process alive.
  try {
    await db.query(`DELETE FROM gov_provisions WHERE slug LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM gov_pipeline_runs WHERE run_by LIKE $1`, [`${BY}%`])
    await db.query(`DELETE FROM gov_pipeline_candidates WHERE key LIKE $1`, [`%${TAG}%`])
  } finally {
    await db.end()
  }
})

// An Inventory in the shape of the Milano file, with keys no one else uses.
const inventory = () => ({
  entity: ENTITY,
  sources: {
    SVC: { name: 'Catalogo dei servizi', url: `https://example.org/${TAG}/servizi`, verified: '79 pages' },
    OD: { name: 'Open data', url: `https://example.org/${TAG}/dati`, verified: 'titles only' },
    NEWS: { name: 'News sites', url: null, verified: 'not official' },
  },
  candidates: [
    {
      key: `${TAG}-tpl`,
      title: `Trasporto pubblico locale ${TAG}`,
      resolution: 'new',
      reason: 'The service contract lists the networks as one set.',
      tagline: 'Metropolitana, tram, filobus e autobus',
      status: 'active',
      names: ['TPL'],
      sources: ['SVC'],
    },
    {
      key: `${TAG}-metropolitana`,
      title: `Metropolitana ${TAG}`,
      resolution: 'same-as-existing',
      reason: 'The network.',
      tagline: 'La rete metropolitana',
      status: 'active',
      names: ['Metro', 'M'],
      externalIds: { wikidata: 'Q735559' },
      parent: `${TAG}-tpl`,
      sources: ['SVC', 'OD', 'NEWS'],
    },
    {
      key: `${TAG}-pums`,
      title: `PUMS ${TAG}`,
      resolution: 'not-a-provision',
      reason: 'A plan stating intended actions.',
      names: [],
      sources: ['OD'],
    },
  ],
  initiativeLeads: [
    {
      title: `Prolungamento M1 ${TAG}`,
      touches: `${TAG}-metropolitana`,
      note: 'also in the DUP',
      groupingOpen: true,
      sources: ['SVC'],
    },
    { title: `Nuove ZTL ${TAG}`, sources: ['OD'] },
  ],
})

// The stored Candidates of this file's Inventory. A Lead's key is the slug of
// its title, so the tag is at its end.
const stored = async () =>
  (await findCandidates(db, { entity: ENTITY })).filter((c) => c.key.includes(TAG))
const byKey = (candidates, key) => candidates.find((c) => c.key === key)

test('every entry becomes a Candidate with its fields unchanged, and every Lead an unresolved initiative Candidate', async () => {
  await migrateInventory(db, inventory(), { by: BY })
  const candidates = await stored()
  assert.equal(candidates.length, 5)

  const metro = byKey(candidates, `${TAG}-metropolitana`)
  assert.equal(metro.kind, 'provision')
  assert.equal(metro.title, `Metropolitana ${TAG}`)
  assert.equal(metro.verdict, 'same-as-existing')
  assert.equal(metro.reason, 'The network.')
  assert.equal(metro.tagline, 'La rete metropolitana')
  assert.equal(metro.status, 'active')
  assert.deepEqual(metro.names, ['Metro', 'M'])
  assert.deepEqual(metro.external_ids, { wikidata: 'Q735559' })
  assert.equal(metro.parent_key, `${TAG}-tpl`)

  const pums = byKey(candidates, `${TAG}-pums`)
  assert.equal(pums.verdict, 'not-a-provision')
  assert.equal(pums.tagline, null)
  assert.equal(pums.status, null)

  const lead = byKey(candidates, `prolungamento-m1-${TAG}`)
  assert.equal(lead.kind, 'initiative')
  assert.equal(lead.verdict, 'unresolved')
  assert.equal(lead.title, `Prolungamento M1 ${TAG}`)
  assert.match(lead.notes, new RegExp(`touches: ${TAG}-metropolitana`))
  assert.match(lead.notes, /groupingOpen: true/)
  assert.match(lead.notes, /also in the DUP/)
  assert.equal(byKey(candidates, `nuove-ztl-${TAG}`).notes, null)
})

test("each source of an entry becomes one Mention at the source's URL; a source with no URL is kept in the notes", async () => {
  const metro = byKey(await stored(), `${TAG}-metropolitana`)
  assert.deepEqual(
    metro.mentions.map((m) => [m.wording, m.url, m.seen_on]).sort(),
    [
      [`Metropolitana ${TAG}`, `https://example.org/${TAG}/dati`, '2026-12-08'],
      [`Metropolitana ${TAG}`, `https://example.org/${TAG}/servizi`, '2026-12-08'],
    ]
  )
  assert.match(metro.mentions.find((m) => m.url.endsWith('/dati')).context, /Open data/)
  assert.match(metro.notes, /News sites/)
})

test('each accepted entry gets one create Edit, already approved; applied, the Provisions keep their parents', async () => {
  const edits = (
    await db.query(
      `SELECT e.*, c.key FROM gov_pipeline_edits e
       JOIN gov_pipeline_candidates c ON c.id = e.candidate_id
       JOIN gov_pipeline_runs r ON r.id = e.run_id
       WHERE r.run_by = $1 ORDER BY c.key`,
      [BY]
    )
  ).rows
  assert.deepEqual(
    edits.map((e) => [e.key, e.operation, e.state, e.class, e.decided_by]),
    [
      [`${TAG}-metropolitana`, 'create', 'approved', 'identity', BY],
      [`${TAG}-tpl`, 'create', 'approved', 'identity', BY],
    ]
  )
  const runs = (await db.query(`SELECT * FROM gov_pipeline_runs WHERE run_by = $1`, [BY])).rows
  assert.equal(runs.length, 1)
  assert.equal(runs[0].request, 'migration')
  assert.equal(runs[0].scope, 'Milano Inventory file (tooling/scripts/gov-pipeline/milano-inventory/inventory.mjs)')

  await applyEdits(db, { runId: runs[0].id })
  const provisions = (
    await db.query(
      `SELECT p.slug, p.title, p.tagline, p.status, parent.slug AS parent
       FROM gov_provisions p LEFT JOIN gov_provisions parent ON parent.id = p.parent_id
       WHERE p.slug LIKE $1 ORDER BY p.slug`,
      [`${TAG}-%`]
    )
  ).rows
  assert.deepEqual(provisions, [
    {
      slug: `${TAG}-metropolitana`,
      title: `Metropolitana ${TAG}`,
      tagline: 'La rete metropolitana',
      status: 'active',
      parent: `${TAG}-tpl`,
    },
    {
      slug: `${TAG}-tpl`,
      title: `Trasporto pubblico locale ${TAG}`,
      tagline: 'Metropolitana, tram, filobus e autobus',
      status: 'active',
      parent: null,
    },
  ])
})

// Everything of this file's Inventory in the pipeline tables, as one value.
async function snapshot() {
  const rows = async (text) => (await db.query(text, [BY])).rows
  return {
    runs: await rows(`SELECT * FROM gov_pipeline_runs WHERE run_by = $1 ORDER BY id`),
    candidates: await stored(),
    edits: await rows(
      `SELECT e.* FROM gov_pipeline_edits e JOIN gov_pipeline_runs r ON r.id = e.run_id
       WHERE r.run_by = $1 ORDER BY e.id`
    ),
  }
}

test('running it again changes nothing, and leaves nothing pending', async () => {
  const before = await snapshot()
  const again = await migrateInventory(db, inventory(), { by: BY })
  assert.deepEqual(again, { run: null, candidates: 0, mentions: 0, edits: 0 })
  assert.deepEqual(await snapshot(), before)
  assert.deepEqual(
    (await listPendingEdits(db, { entity: ENTITY })).filter((e) => e.candidate?.key.includes(TAG)),
    []
  )
})

test('a later verdict is not overwritten by running it again', async () => {
  await db.query(
    `UPDATE gov_pipeline_candidates SET verdict = 'other-entity', reason = 'Decided later' WHERE key = $1`,
    [`${TAG}-pums`]
  )
  await migrateInventory(db, inventory(), { by: BY })
  assert.equal(byKey(await stored(), `${TAG}-pums`).verdict, 'other-entity')
})

test('an accepted entry whose Provision is already there is linked to it and gets no Edit', async () => {
  const [{ entity_id }] = await stored()
  const key = `${TAG}-zone-30`
  const {
    rows: [existing],
  } = await db.query(
    `INSERT INTO gov_provisions (entity_id, title, slug, status) VALUES ($1, $2, $3, 'active') RETURNING id`,
    [entity_id, `Zone 30 ${TAG}`, key]
  )
  const result = await migrateInventory(
    db,
    {
      ...inventory(),
      candidates: [
        { key, title: `Zone 30 ${TAG}`, resolution: 'new', reason: 'r', tagline: 't', status: 'active', names: [], sources: [] },
      ],
      initiativeLeads: [],
    },
    { by: BY }
  )
  assert.equal(result.candidates, 1)
  assert.equal(result.edits, 0)
  assert.equal(byKey(await stored(), key).provision_id, existing.id)
})

test('a migration that fails part-way writes nothing, and a rerun on the corrected file writes it all', async () => {
  const by = `${BY}:broken`
  const entry = (name, status) => ({
    key: `${TAG}-broken-${name}`,
    title: `${name} ${TAG}`,
    resolution: 'new',
    reason: 'r',
    tagline: 't',
    status,
    names: [],
    sources: [],
  })
  const file = (status) => ({
    entity: ENTITY,
    sources: {},
    candidates: [entry('uno', 'active'), entry('due', status)],
    initiativeLeads: [],
  })
  const written = async () => ({
    candidates: (await stored()).filter((c) => c.key.includes('-broken-')).length,
    runs: (await db.query(`SELECT count(*)::int AS n FROM gov_pipeline_runs WHERE run_by = $1`, [by])).rows[0].n,
  })

  // The Candidates are recorded, then the second create Edit is refused.
  await assert.rejects(migrateInventory(db, file('no-such-status'), { by }), /gov_provisions_status_check/)
  assert.deepEqual(await written(), { candidates: 0, runs: 0 })

  const result = await migrateInventory(db, file('active'), { by })
  assert.equal(result.candidates, 2)
  assert.equal(result.edits, 2)
  assert.deepEqual(await written(), { candidates: 2, runs: 1 })
  const states = await db.query(`SELECT state FROM gov_pipeline_edits WHERE run_id = $1`, [result.run.id])
  assert.deepEqual(states.rows, [{ state: 'approved' }, { state: 'approved' }])
})

test('on a database without them, the Milano Inventory brings its accepted Provisions back with slug, title, tagline, status and parent', async () => {
  const accepted = milano.candidates.filter((c) => ['new', 'same-as-existing'].includes(c.resolution))
  assert.equal(accepted.length, 63)
  const slugs = accepted.map((c) => c.key)
  const bySlug = (a, b) => a.slug.localeCompare(b.slug)

  const seeded = async () =>
    (await db.query(`SELECT id, slug FROM gov_provisions WHERE slug = ANY($1) ORDER BY id`, [slugs])).rows
  const before = await seeded()

  // Tried out and rolled back: the seed's Provisions are other tests' fixtures.
  const provisions = await dryRun(db, async () => {
    const { id } = await findEntity(db, milano.entity)
    await db.query(`DELETE FROM gov_pipeline_candidates WHERE entity_id = $1 AND key = ANY($2)`, [
      id,
      inventoryRecords(milano).map((r) => r.key),
    ])
    await db.query(`DELETE FROM gov_provisions WHERE entity_id = $1 AND slug = ANY($2)`, [id, slugs])

    const result = await migrateInventory(db, milano, { by: BY })
    assert.equal(result.candidates, 143)
    assert.equal(result.edits, 63)
    const applied = await applyEdits(db, { runId: result.run.id })
    assert.equal(applied.length, 63)

    const { rows } = await db.query(
      `SELECT p.slug, p.title, p.tagline, p.status, parent.slug AS parent
       FROM gov_provisions p LEFT JOIN gov_provisions parent ON parent.id = p.parent_id
       WHERE p.entity_id = $1 AND p.slug = ANY($2)`,
      [id, slugs]
    )
    return rows.sort(bySlug)
  })

  assert.deepEqual(
    provisions,
    accepted
      .map((c) => ({ slug: c.key, title: c.title, tagline: c.tagline, status: c.status, parent: c.parent ?? null }))
      .sort(bySlug)
  )
  const atm = provisions.find((p) => p.slug === 'partecipazione-atm')
  assert.deepEqual([atm.title, atm.status, atm.parent], ['Partecipazione ATM', 'active', 'partecipazioni'])
  assert.equal(provisions.filter((p) => p.parent).length, 17)

  // Nothing of it stayed: the seed's rows are the ones that were there.
  assert.deepEqual(await seeded(), before)
})

test('the Milano Inventory gives 108 Candidates, 63 of them accepted, and 35 Leads', () => {
  const records = inventoryRecords(milano)
  const provisions = records.filter((r) => r.kind === 'provision')
  const count = (verdict) => provisions.filter((r) => r.verdict === verdict).length
  assert.equal(provisions.length, 108)
  assert.equal(count('new'), 59)
  assert.equal(count('same-as-existing'), 4)
  assert.equal(count('not-a-provision'), 18)
  assert.equal(count('other-entity'), 21)
  assert.equal(count('unresolved'), 6)
  assert.equal(provisions.filter((r) => r.parent_key).length, 17)

  const leads = records.filter((r) => r.kind === 'initiative')
  assert.equal(leads.length, 35)
  assert.ok(leads.every((r) => r.verdict === 'unresolved'))
  assert.equal(new Set(leads.map((r) => r.key)).size, 35)

  // Area C, the first entry of the file.
  const pedaggi = provisions[0]
  assert.equal(pedaggi.key, 'pedaggi-urbani')
  assert.equal(pedaggi.title, 'Pedaggi urbani')
  assert.equal(pedaggi.tagline, "Ticket d'ingresso per i veicoli nel centro città (Area C)")
  assert.deepEqual(pedaggi.external_ids, { wikipediaIt: 'Pedaggi_urbani_di_Milano', wikidataAreaC: 'Q10945656' })
  assert.equal(pedaggi.mentions.length, 8)
  assert.equal(pedaggi.mentions[0].url, 'https://www.comune.milano.it/servizi')
})
