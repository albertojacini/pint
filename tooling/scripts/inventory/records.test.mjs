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
import { startSweep, addChecklistEntries, supplyDocument, recordMentions, recordCandidates, findCandidates } from './store.mjs'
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

  const later = await mention(sweep, OUTSIDE, 'Faber')
  const edits = (await db.query(`SELECT count(*)::int AS n FROM research_edits WHERE candidate_id = $1`, [c.id])).rows[0].n
  await recordCandidates(db, { sweepId: sweep.id, candidates: [{ key: c.key, mentions: [later.id] }] })
  assert.deepEqual(await sources('provision_id', created.provision_id), [first.url, later.url].sort())
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM research_edits WHERE candidate_id = $1`, [c.id])).rows[0].n, edits)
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
