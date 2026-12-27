/**
 * The end of a Sweep: accepted Candidates become the records Pint shows, with
 * the Documents they were found in, and the user approves from one table.
 * Runs against the local database, seeded (`pnpm db:reset`); no network.
 * Everything carries a tag unique to this run and is removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { resolveTarget, connect } from '../db/target.mjs'
import { startSweep, addChecklistEntries, supplyDocument, recordMentions, recordCandidates, findCandidates, openMentions, detachDocument, sweepReport } from './store.mjs'
import { approvalTable } from './approval.mjs'
import { proposeEdits, decideEdits, applyEdits } from '../research/edits.mjs'

// Not the Entity and root pairs of the other test files, which run at the same
// time (store.test.mjs expects Lombardia's education never swept).
const ENTITY = 'regione-lombardia'
const TAG = `t${randomUUID().slice(0, 8)}`
const BY = `test:${TAG}`
// The Region's own site, and a newspaper outside it.
const OWN = `https://www.regione.lombardia.it/${TAG}`
const OUTSIDE = `https://${TAG}.example.org`

let db
let n = 0
const key = (name) => `${TAG}-${name}-${++n}`

before(async () => {
  db = await connect(resolveTarget({ prod: false }))
})

after(async () => {
  try {
    await db.query(`DELETE FROM gov_provisions WHERE slug LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM gov_initiatives WHERE slug LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM research_edits WHERE proposed_by = $1`, [BY])
    await db.query(`DELETE FROM inventory_sweeps WHERE started_by = $1`, [BY])
    await db.query(`DELETE FROM inventory_candidates WHERE key LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM sou_documents WHERE url LIKE $1 OR url LIKE $2`, [`${OWN}/%`, `${OUTSIDE}/%`])
    await db.query(`DELETE FROM sou_publishers WHERE name = $1`, [new URL(OUTSIDE).hostname])
  } finally {
    await db.end()
  }
})

const sweepOn = (category) => startSweep(db, { entity: ENTITY, category, by: BY })

// A Mention of `wording` in a new Document at `site`, collected by the Sweep. @returns the Mention.
async function mention(sweep, site, wording) {
  const place = `Place ${site}`
  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place }] })
  const url = `${site}/${++n}`
  const document = await supplyDocument(db, { sweepId: sweep.id, place, url, file: 'page.txt', bytes: Buffer.from(`${wording} ${n}`) })
  const [m] = await recordMentions(db, { sweepId: sweep.id, documentId: document.id, mentions: [{ wording }] })
  return { ...m, url }
}

// The create Edit of a Candidate, proposed, approved and applied.
async function create(sweep, c, confidence = 0.9) {
  const [edit] = await proposeEdits(db, { by: BY, sweepId: sweep.id, edits: [{ operation: 'create', candidate_id: c.id, confidence }] })
  await decideEdits(db, { ids: [edit.id], decision: 'approved', by: BY })
  await applyEdits(db, { ids: [edit.id] })
  return (await findCandidates(db, { entity: ENTITY, key: c.key }))[0]
}

const sources = async (column, id) =>
  (await db.query(`SELECT d.url FROM gov_record_documents r JOIN sou_documents d ON d.id = r.document_id WHERE r.${column} = $1 ORDER BY d.url`, [id])).rows.map(
    (r) => r.url
  )

test('a created record is linked to the Documents its Mentions are in, and to those Mentioned later, without an Edit', async () => {
  const sweep = await sweepOn('economy')
  const first = await mention(sweep, OWN, 'Bando Faber')
  const [c] = await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [{ key: key('bando-faber'), title: 'Bando Faber', category: 'business-support', verdict: 'provision', reason: 'A standing grant', mentions: [first.id] }],
  })
  const created = await create(sweep, c)
  assert.deepEqual(await sources('provision_id', created.provision_id), [first.url])

  const later = await mention(sweep, OUTSIDE, 'Bando Faber')
  const edits = (await db.query(`SELECT count(*)::int AS n FROM research_edits WHERE candidate_id = $1`, [c.id])).rows[0].n
  await recordCandidates(db, { sweepId: sweep.id, candidates: [{ key: c.key, mentions: [later.id] }] })
  assert.deepEqual(await sources('provision_id', created.provision_id), [first.url, later.url].sort())
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM research_edits WHERE candidate_id = $1`, [c.id])).rows[0].n, edits)
})

// The other names of a record, and the Edits proposed on it that set them.
const namesOf = async (table, id) => (await db.query(`SELECT other_names FROM ${table} WHERE id = $1`, [id])).rows[0].other_names
const nameEdits = async (id) =>
  (await db.query(`SELECT * FROM research_edits WHERE target_id = $1 AND operation = 'update' AND payload ? 'other_names' ORDER BY seq`, [id])).rows

test("a created record carries its Candidate's other names, its own title not among them", async () => {
  const sweep = await sweepOn('economy')
  for (const [verdict, table, link] of [['provision', 'gov_provisions', 'provision_id'], ['initiative', 'gov_initiatives', 'initiative_id']]) {
    const [c] = await recordCandidates(db, {
      sweepId: sweep.id,
      candidates: [{ key: key('sportello'), title: 'Sportello imprese', names: ['SUAP', 'sportello imprese', 'Impresa in un giorno', 'suap'], category: 'business-support', verdict, reason: 'Listed' }],
    })
    assert.deepEqual(await namesOf(table, (await create(sweep, c))[link]), ['SUAP', 'Impresa in un giorno'])
  }
})

test('a new wording attached later to an accepted Candidate is added to its record through an Edit; a repeated one is not', async () => {
  const sweep = await sweepOn('economy')
  const first = await mention(sweep, OWN, 'Bando Vetrine')
  const [c] = await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [{ key: key('bando-vetrine'), title: 'Bando Vetrine', names: ['Vetrine 2026'], category: 'business-support', verdict: 'provision', reason: 'A grant', mentions: [first.id] }],
  })
  const { provision_id: id } = await create(sweep, c)
  const attach = async (wording, more = {}) => {
    const m = await mention(sweep, OUTSIDE, wording)
    await recordCandidates(db, { sweepId: sweep.id, candidates: [{ key: c.key, mentions: [m.id], ...more }] })
    return m
  }
  const pending = async () => (await nameEdits(id)).filter((e) => e.state === 'pending')

  // Its title and a name it has, whatever the case: nothing new.
  await attach('bando vetrine')
  await attach('VETRINE 2026')
  assert.deepEqual(await nameEdits(id), [])

  // Two new ones before the user decides: one Edit, with both and the Documents of both.
  const a = await attach('Contributo vetrine')
  const b = await attach('Negozi illuminati')
  const [edit, ...others] = await pending()
  assert.deepEqual(others, [])
  assert.deepEqual([edit.sweep_id, edit.payload], [sweep.id, { other_names: ['Vetrine 2026', 'Contributo vetrine', 'Negozi illuminati'] }])
  assert.deepEqual([...edit.document_ids].sort(), [a.document_id, b.document_id].sort())
  assert.deepEqual(await namesOf('gov_provisions', id), ['Vetrine 2026'])
  await decideEdits(db, { ids: [edit.id], decision: 'approved', by: BY })
  await applyEdits(db, { ids: [edit.id] })
  assert.deepEqual(await namesOf('gov_provisions', id), ['Vetrine 2026', 'Contributo vetrine', 'Negozi illuminati'])
  await attach('contributo vetrine')
  assert.deepEqual(await pending(), [])

  // One the user refused is not proposed again when another Document repeats it.
  await attach('Bando negozi')
  await decideEdits(db, { ids: (await pending()).map((e) => e.id), decision: 'rejected', by: BY })
  await attach('Bando negozi')
  assert.deepEqual(await pending(), [])

  // A name given to the Candidate itself is added too (a record merged into this one).
  await recordCandidates(db, { sweepId: sweep.id, candidates: [{ key: c.key, names: ['Vetrine 2026', 'Vetrine accese'] }] })
  assert.deepEqual((await pending()).map((e) => e.payload.other_names.at(-1)), ['Vetrine accese'])
})

test("a record that lacks its Candidate's names gets them proposed when the Candidate is recorded again, once", async () => {
  const sweep = await sweepOn('economy')
  const c = { key: key('mercati'), title: 'Mercati coperti', names: ['Mercati rionali'], category: 'business-support', verdict: 'provision', reason: 'Listed', mentions: [(await mention(sweep, OWN, 'Mercati coperti')).id] }
  const [stored] = await recordCandidates(db, { sweepId: sweep.id, candidates: [c] })
  const { provision_id: id } = await create(sweep, stored)
  // As a record made before records had other names.
  await db.query(`UPDATE gov_provisions SET other_names = '{}' WHERE id = $1`, [id])
  await recordCandidates(db, { sweepId: sweep.id, candidates: [c] })
  await recordCandidates(db, { sweepId: sweep.id, candidates: [c] })
  const edits = await nameEdits(id)
  assert.deepEqual(edits.map((e) => [e.state, e.payload]), [['pending', { other_names: ['Mercati rionali'] }]])

  // Retitled to that very name before the Edit is applied: a title is never among the other names.
  await db.query(`UPDATE gov_provisions SET title = 'Mercati rionali' WHERE id = $1`, [id])
  await decideEdits(db, { ids: [edits[0].id], decision: 'approved', by: BY })
  await applyEdits(db, { ids: [edits[0].id] })
  assert.deepEqual(await namesOf('gov_provisions', id), [])
})

test('a Document attached by mistake comes off a Candidate and its record, and its Mention is open again', async () => {
  const sweep = await sweepOn('economy')
  const right = await mention(sweep, OWN, 'Bando Nidi')
  const wrong = await mention(sweep, OWN, 'Inclusione')
  const [c] = await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [
      { key: key('bando-nidi'), title: 'Bando Nidi', category: 'business-support', verdict: 'provision', reason: 'A standing grant', mentions: [right.id, wrong.id] },
    ],
  })
  const created = await create(sweep, c)
  const documentOf = (m) => c.mentions.find((x) => x.id === m.id).document_id
  const detach = (m, reason = 'Another project') => detachDocument(db, { sweepId: sweep.id, key: c.key, documentId: documentOf(m), reason, by: BY })

  await assert.rejects(detach(wrong, ''), /reason/)
  const detached = await detach(wrong)
  assert.deepEqual(detached.mentions.map((m) => m.id), [right.id])
  assert.deepEqual(await sources('provision_id', created.provision_id), [right.url])
  assert.ok((await openMentions(db, sweep.id)).some((m) => m.id === wrong.id))
  const line = (await sweepReport(db, sweep.id)).log.find((l) => l.action === 'document.detached' && l.detail.candidate_id === c.id)
  assert.match(line.message, /Another project/)

  await assert.rejects(detach(wrong), /is not on/)
  // The last one is refused, and stays.
  await assert.rejects(detach(right), /no Mention left/)
  assert.deepEqual(await sources('provision_id', created.provision_id), [right.url])
})

test('the app reads a record\'s sources', async () => {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE anon')
    await db.query('SELECT provision_id, initiative_id, document_id FROM gov_record_documents LIMIT 1')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('an announced Initiative needs a Mention from a Document published outside the Entity', async () => {
  const sweep = await sweepOn('labour')
  const own = await mention(sweep, OWN, 'Nuovo campus')
  const announced = { key: key('nuovo-campus'), title: 'Nuovo campus', category: 'labour', verdict: 'initiative', reason: 'End state named', status: 'announced' }

  await assert.rejects(recordCandidates(db, { sweepId: sweep.id, candidates: [{ ...announced, mentions: [own.id] }] }), /outside/)
  assert.deepEqual(await findCandidates(db, { entity: ENTITY, key: announced.key }), [])

  const outside = await mention(sweep, OUTSIDE, 'campus della Regione')
  const [c] = await recordCandidates(db, { sweepId: sweep.id, candidates: [{ ...announced, mentions: [own.id, outside.id] }] })
  assert.equal(c.status, 'announced')
  assert.deepEqual(
    c.mentions.map((m) => m.own),
    [true, false]
  )
})

test('a status must be one its kind can have', async () => {
  const sweep = await sweepOn('labour')
  await assert.rejects(
    recordCandidates(db, {
      sweepId: sweep.id,
      candidates: [{ key: key('borsa'), title: 'Dote scuola', category: 'labour', verdict: 'provision', reason: 'A standing grant', status: 'announced' }],
    }),
    /status/
  )
})

test('the approval table: every Verdict of the Sweep, pending Edits least sure first, questions, open counts', async () => {
  const sweep = await sweepOn('environment')
  const [sure, unsure, rejected, asked, looking] = await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [
      { key: key('parchi'), title: 'Parchi regionali', category: 'environment', verdict: 'provision', reason: 'Listed' },
      { key: key('aria'), title: 'Piano aria', category: 'environment', verdict: 'provision', reason: 'Maybe a plan' },
      { key: key('pra'), title: 'PRA', category: 'environment', verdict: 'neither', reason: 'A plan stating intended actions' },
      { key: key('bonifiche'), title: 'Bonifiche', category: 'environment', waiting_for: 'answer', waiting_on: 'One programme or many?' },
      { key: key('boschi'), title: 'Boschi', category: 'environment', waiting_for: 'first-look' },
    ],
  })
  await proposeEdits(db, {
    by: BY,
    sweepId: sweep.id,
    edits: [
      { operation: 'create', candidate_id: sure.id, confidence: 0.9 },
      { operation: 'create', candidate_id: unsure.id, confidence: 0.3 },
    ],
  })

  const table = await approvalTable(db, sweep.id)
  assert.deepEqual(
    table.verdicts.map((v) => [v.key, v.verdict]).sort(),
    [[rejected.key, 'neither'], [sure.key, 'provision'], [unsure.key, 'provision']].sort()
  )
  assert.deepEqual(table.edits.map((e) => e.candidate.key), [unsure.key, sure.key])
  assert.deepEqual(table.questions.map((q) => [q.key, q.waiting_on]), [[asked.key, 'One programme or many?']])
  // Open Candidates of the Entity under the Sweep's root, whichever Sweep recorded them.
  assert.deepEqual(table.open, { 'first-look': 1, document: 0, answer: 1 })
  assert.equal(looking.waiting_for, 'first-look')
})

test('the approval table shows the root\'s Provisions as a tree, with the pending Edits applied', async () => {
  const sweep = await sweepOn('environment')
  const provision = (name, title, category, more = {}) => ({ key: key(name), title, category, verdict: 'provision', reason: 'Listed', ...more })
  const [parks, orti] = await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [provision('parchi', 'Parchi', 'parks-and-green-spaces'), provision('orti', 'Orti urbani', 'parks-and-green-spaces')],
  })
  const parksRecord = (await create(sweep, parks)).provision_id
  const ortiRecord = (await create(sweep, orti)).provision_id
  // A child still to create, under another sub-area than its parent's; a loose one; an existing one moved under the parent.
  const [alberi, rifiuti] = await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [
      provision('alberi', 'Alberi monumentali', 'nature-and-animals', { parent_key: parks.key }),
      provision('rifiuti', 'Raccolta rifiuti', 'waste'),
    ],
  })
  const page = await mention(sweep, OWN, 'Orti urbani nei parchi')
  await proposeEdits(db, {
    by: BY,
    sweepId: sweep.id,
    edits: [
      { operation: 'create', candidate_id: alberi.id, confidence: 0.9 },
      { operation: 'create', candidate_id: rifiuti.id, confidence: 0.9 },
      { operation: 'update', target_id: ortiRecord, payload: { parent_id: parksRecord }, document_ids: [page.document_id], confidence: 0.8 },
    ],
  })

  const { tree } = await approvalTable(db, sweep.id)
  const area = (k) => tree.find((a) => a.category.key === k)
  const mine = (nodes) => nodes.filter((n) => [parks, orti, alberi, rifiuti].some((c) => c.key === n.slug))

  const [parent] = mine(area('parks-and-green-spaces').provisions)
  assert.deepEqual([parent.title, parent.pending], ['Parchi', null])
  assert.deepEqual(parent.children.map((c) => [c.title, c.pending]), [['Alberi monumentali', 'create'], ['Orti urbani', 'update']])
  // A child is listed under its parent only, and does not count as having no parent.
  assert.deepEqual(mine(area('nature-and-animals')?.provisions ?? []), [])
  assert.deepEqual(mine(area('waste').provisions).map((n) => [n.title, n.pending, n.children]), [['Raccolta rifiuti', 'create', []]])
  assert.equal(area('parks-and-green-spaces').top_level, area('parks-and-green-spaces').provisions.length)
  // The record itself is untouched until the Edit is applied.
  assert.equal((await db.query(`SELECT parent_id FROM gov_provisions WHERE id = $1`, [ortiRecord])).rows[0].parent_id, null)
})
