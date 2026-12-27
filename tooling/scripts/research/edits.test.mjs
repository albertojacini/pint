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
import { startSweep, recordCandidates, findCandidates, findCategory, addChecklistEntries, supplyDocument, recordMentions } from '../inventory/store.mjs'

// Not the Entity and root pairs the Inventory's tests sweep: the files run at
// once, and an Entity has one open Sweep per root Category.
const ENTITY = 'regione-lombardia'
const TAG = `t${randomUUID().slice(0, 8)}`
const BY = `test:${TAG}`

const SITE = `https://www.regione.lombardia.it/${TAG}`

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
    await db.query(
      `DELETE FROM gov_changes WHERE target_id IN (
         SELECT id FROM gov_provisions WHERE slug LIKE $1 UNION ALL SELECT id FROM gov_initiatives WHERE slug LIKE $1)`,
      [`${TAG}-%`]
    )
    await db.query(`DELETE FROM gov_provisions WHERE slug LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM gov_initiatives WHERE slug LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM research_edits WHERE proposed_by = $1`, [BY])
    await db.query(`DELETE FROM inventory_candidates WHERE key LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM inventory_sweeps WHERE started_by = $1`, [BY])
    await db.query(`DELETE FROM sou_documents WHERE url LIKE $1`, [`${SITE}/%`])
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

test("a create's payload sets only title, tagline and Category over the Candidate's; status and first-named day come from the Candidate alone", async () => {
  const c = await accepted({ key: key('bike-sharing'), title: 'BikeMi', verdict: 'initiative', status: undefined })
  for (const payload of [{ status: 'planned' }, { first_named_on: '2020-01-01' }, { slug: 'altro' }, { entity_id: c.id }, { administration_id: c.id }]) {
    await assert.rejects(propose(c, { payload }), new RegExp(`A create sets only title, tagline, category_id.*not ${Object.keys(payload)[0]}`))
  }
  await assert.rejects(propose(c, { payload: { tagline: 'x'.repeat(101) } }), /100/)
  const [edit] = await propose(c, { payload: { title: 'BikeMi, bike sharing', tagline: 'Biciclette condivise', category_id: 'public-transport' } })
  await decideEdits(db, { ids: [edit.id], decision: 'approved', by: BY })
  await applyEdits(db, { ids: [edit.id] })
  const stored = await row('gov_initiatives', (await candidate(c.key)).initiative_id)
  assert.deepEqual(
    [stored.title, stored.tagline, stored.category_id, stored.status],
    ['BikeMi, bike sharing', 'Biciclette condivise', (await findCategory(db, 'public-transport')).id, null]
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

// A Document the Sweep collected, saying `text`. @returns the Document.
async function document(text, sweep = sweepId) {
  await addChecklistEntries(db, { sweepId: sweep, entries: [{ place: 'Pages' }] })
  return supplyDocument(db, { sweepId: sweep, place: 'Pages', url: `${SITE}/${++n}`, file: 'page.txt', bytes: Buffer.from(text) })
}

// Propose one Edit, approve and apply it. @returns the applied Edit.
async function decided(edit, sweep = sweepId) {
  const [proposed] = await proposeEdits(db, { by: BY, sweepId: sweep, edits: [{ confidence: 0.8, ...edit }] })
  await decideEdits(db, { ids: [proposed.id], decision: 'approved', by: BY })
  return (await applyEdits(db, { ids: [proposed.id] }))[0]
}

const sourcesOf = async (column, id) =>
  (await db.query(`SELECT document_id FROM gov_record_documents WHERE ${column} = $1 ORDER BY document_id`, [id])).rows.map((r) => r.document_id)

test('an update Edit corrects title, tagline, Category or parent, and makes its Documents sources of the record', async () => {
  const parent = await accepted({ key: key('ztl'), title: 'ZTL' })
  const c = await accepted()
  await create(parent)
  await create(c)
  const { provision_id } = await candidate(c.key)
  const page = await document('Zone 30 e strade scolastiche')

  const applied = await decided({
    operation: 'update',
    candidate_id: c.id,
    payload: { title: 'Zone 30 e strade scolastiche', category_id: 'road-safety', parent_id: (await candidate(parent.key)).provision_id },
    document_ids: [page.id],
  })

  assert.deepEqual([applied.state, applied.target_id, applied.target_table], ['applied', provision_id, 'gov_provisions'])
  const provision = await row('gov_provisions', provision_id)
  const roadSafety = (await db.query(`SELECT id FROM tax_categories WHERE key = 'road-safety'`)).rows[0].id
  assert.deepEqual(
    [provision.title, provision.tagline, provision.category_id, provision.parent_id],
    ['Zone 30 e strade scolastiche', 'Strade con limite a 30 km/h', roadSafety, (await candidate(parent.key)).provision_id]
  )
  assert.ok((await sourcesOf('provision_id', provision_id)).includes(page.id))
  // The Candidate follows its record under the new parent.
  assert.equal((await candidate(c.key)).parent_key, parent.key)
})

test('an update Edit names the Documents that show it, and sets only title, tagline, Category or parent', async () => {
  const c = await accepted()
  await create(c)
  const page = await document('Zone 30')
  const propose1 = (edit) => proposeEdits(db, { by: BY, sweepId, edits: [{ operation: 'update', candidate_id: c.id, confidence: 0.8, ...edit }] })

  await assert.rejects(propose1({ payload: { title: 'Zone 30 bis' } }), /Documents/)
  await assert.rejects(propose1({ payload: { title: 'Zone 30 bis' }, document_ids: [randomUUID()] }), /No Document/)
  await assert.rejects(propose1({ payload: { status: 'ended' }, document_ids: [page.id] }), /status/)
  await assert.rejects(propose1({ payload: {}, document_ids: [page.id] }), /nothing/)
})

test('a status Edit records that the thing ended in the world; the record stays', async () => {
  const c = await accepted({ key: key('tram-storico'), title: 'Tram storico', verdict: 'initiative', category: 'public-transport', status: 'in_progress' })
  await create(c)
  const { initiative_id } = await candidate(c.key)
  const page = await document('Il progetto del tram storico è stato abbandonato')

  await assert.rejects(
    proposeEdits(db, { by: BY, sweepId, edits: [{ operation: 'status', candidate_id: c.id, confidence: 0.8, payload: { status: 'ended' }, document_ids: [page.id] }] }),
    /status "ended"/
  )
  await assert.rejects(
    proposeEdits(db, { by: BY, sweepId, edits: [{ operation: 'status', candidate_id: c.id, confidence: 0.8, payload: { status: 'dropped', title: 'x' }, document_ids: [page.id] }] }),
    /only "status"/
  )
  await decided({ operation: 'status', candidate_id: c.id, payload: { status: 'dropped' }, document_ids: [page.id] })

  const initiative = await row('gov_initiatives', initiative_id)
  assert.deepEqual([initiative.status, initiative.title], ['dropped', 'Tram storico'])
  assert.ok((await sourcesOf('initiative_id', initiative_id)).includes(page.id))
})

test('update, status, merge and remove refuse a target that does not exist', async () => {
  const page = await document('Pagina')
  const waiting = (await recordCandidates(db, { sweepId, candidates: [{ key: key('nuovo'), title: 'Nuovo', category: 'roads-and-streets', verdict: 'provision', reason: 'A service' }] }))[0]
  const c = await accepted()
  await create(c)
  const { provision_id } = await candidate(c.key)
  const missing = randomUUID()
  const tries = [
    { operation: 'update', target_id: missing, payload: { title: 'X' }, document_ids: [page.id] },
    { operation: 'update', candidate_id: waiting.id, payload: { title: 'X' }, document_ids: [page.id] },
    { operation: 'status', target_id: missing, payload: { status: 'ended' }, document_ids: [page.id] },
    { operation: 'merge', target_id: missing, merge_source_id: provision_id },
    { operation: 'merge', target_id: provision_id, merge_source_id: missing },
    { operation: 'merge', target_id: provision_id, merge_source_id: provision_id },
    { operation: 'remove', target_id: missing },
  ]
  for (const edit of tries) {
    await assert.rejects(proposeEdits(db, { by: BY, sweepId, edits: [{ confidence: 0.5, ...edit }] }), /No record|no record|into itself/, JSON.stringify(edit))
  }

  // A target gone between proposing and applying is refused when applied.
  const [edit] = await proposeEdits(db, { by: BY, sweepId, edits: [{ operation: 'update', target_id: provision_id, confidence: 0.5, payload: { title: 'X' }, document_ids: [page.id] }] })
  await decideEdits(db, { ids: [edit.id], decision: 'approved', by: BY })
  await db.query(`UPDATE inventory_candidates SET provision_id = NULL WHERE provision_id = $1`, [provision_id])
  await db.query(`DELETE FROM gov_provisions WHERE id = $1`, [provision_id])
  await assert.rejects(applyEdits(db, { ids: [edit.id] }), /No record/)
  // Cleared, so applying the Sweep's Edits in another test does not meet it.
  await db.query(`UPDATE research_edits SET state = 'rejected' WHERE id = $1`, [edit.id])
})

test('a merge folds one record into another and re-points everything that pointed at the one that goes', async () => {
  const stays = await accepted({ key: key('area-b'), title: 'Area B' })
  const goes = await accepted({ key: key('ztl-area-b'), title: 'ZTL Area B' })
  await create(stays)
  await create(goes)
  const child = await accepted({ key: key('area-b-deroghe'), title: 'Deroghe Area B', parent_key: goes.key })
  await create(child)
  const [s, g] = [(await candidate(stays.key)).provision_id, (await candidate(goes.key)).provision_id]
  const [one, both] = [await document('Area B'), await document('ZTL Area B e Area B')]
  await db.query(`INSERT INTO gov_record_documents (provision_id, document_id) VALUES ($1, $2), ($3, $2), ($3, $4)`, [s, both.id, g, one.id])
  const initiative = await accepted({ key: key('telecamere'), title: 'Nuove telecamere Area B', verdict: 'initiative', category: 'roads-and-streets', status: undefined })
  await create(initiative)
  const { initiative_id } = await candidate(initiative.key)
  await db.query(`INSERT INTO gov_initiative_provisions (initiative_id, provision_id, effect) VALUES ($1, $2, 'changes')`, [initiative_id, g])

  await db.query(`UPDATE gov_provisions SET other_names = $2 WHERE id = $1`, [s, ['LEZ']])
  await db.query(`UPDATE gov_provisions SET other_names = $2 WHERE id = $1`, [g, ['lez', 'area b', 'Low-emission zone']])

  const applied = await decided({ operation: 'merge', target_id: s, merge_source_id: g })

  assert.equal(applied.state, 'applied')
  assert.equal(await row('gov_provisions', g), undefined)
  assert.deepEqual((await row('gov_provisions', s)).other_names, ['LEZ', 'Low-emission zone'])
  assert.equal((await candidate(goes.key)).provision_id, s)
  assert.equal((await candidate(goes.key)).verdict, 'provision')
  assert.equal((await row('gov_provisions', (await candidate(child.key)).provision_id)).parent_id, s)
  assert.deepEqual(await sourcesOf('provision_id', s), [one.id, both.id].sort())
  const targets = (await db.query(`SELECT provision_id FROM gov_initiative_provisions WHERE initiative_id = $1`, [initiative_id])).rows
  assert.deepEqual(targets, [{ provision_id: s }])
})

test('a merge folds records of one kind and one Entity only', async () => {
  const p = await accepted()
  const i = await accepted({ key: key('i'), title: 'Un intervento', verdict: 'initiative', status: undefined })
  await create(p)
  await create(i)
  await assert.rejects(
    proposeEdits(db, { by: BY, sweepId, edits: [{ operation: 'merge', target_id: (await candidate(p.key)).provision_id, merge_source_id: (await candidate(i.key)).initiative_id, confidence: 0.5 }] }),
    /one kind/
  )
})

test("a remove Edit deletes a record that was never right; its Candidate is kept, with its rejecting Verdict", async () => {
  const c = await accepted()
  await create(c)
  const { provision_id } = await candidate(c.key)

  // Its Candidate must be rejected first.
  await assert.rejects(
    proposeEdits(db, { by: BY, sweepId, edits: [{ operation: 'remove', candidate_id: c.id, confidence: 0.7 }] }),
    /rejecting Verdict/
  )
  await recordCandidates(db, { sweepId, candidates: [{ key: c.key, verdict: 'neither', reason: 'A campaign, not a service', reopen: { user: 'It is a campaign' } }] })
  const applied = await decided({ operation: 'remove', candidate_id: c.id })

  assert.deepEqual([applied.state, applied.target_id], ['applied', provision_id])
  assert.equal(await row('gov_provisions', provision_id), undefined)
  const kept = await candidate(c.key)
  assert.deepEqual([kept.verdict, kept.reason, kept.provision_id], ['neither', 'A campaign, not a service', null])
})

test('an Initiative given status announced by an Edit needs a Mention published outside the Entity', async () => {
  const own = await document('Nuova linea tranviaria annunciata')
  const [m] = await recordMentions(db, { sweepId, documentId: own.id, mentions: [{ wording: 'Nuova linea tranviaria' }] })
  const c = await accepted({ key: key('tranvia'), title: 'Nuova linea tranviaria', verdict: 'initiative', status: undefined, mentions: [m.id] })
  await create(c)
  // A status Edit to announced.
  await assert.rejects(
    proposeEdits(db, { by: BY, sweepId, edits: [{ operation: 'status', candidate_id: c.id, confidence: 0.6, payload: { status: 'announced' }, document_ids: [own.id] }] }),
    /outside/
  )
})
