/**
 * What the steps of a Sweep need from the store to continue from the tables:
 * which Documents are read, which Mentions are left to resolve, where earlier
 * Sweeps looked, and when a Sweep may close. Runs against the local database,
 * seeded (`pnpm db:reset`); no network. Everything this file writes carries a
 * tag unique to the run and is removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolveTarget, connect } from '../db/target.mjs'
import { proposeEdits, decideEdits } from '../research/edits.mjs'
import {
  startSweep,
  approveSweep,
  addChecklistEntries,
  closeChecklistEntry,
  sweepChecklist,
  supplyDocument,
  markDocumentRead,
  recordMentions,
  recordCandidates,
  openMentions,
  earlierPlaces,
} from './store.mjs'
import { removeSweeps } from './test-fixtures.mjs'

// Roots no other test file sweeps on these Entities: the files run at once.
const ENTITY = 'comune-di-milano'
const TAG = `t${randomUUID().slice(0, 8)}`
const BY = `test:${TAG}`
const SITE = `https://www.comune.milano.it/${TAG}`

let db
let n = 0

before(async () => {
  db = await connect(resolveTarget({ prod: false }))
})

after(async () => {
  try {
    await db.query(`DELETE FROM research_edits WHERE proposed_by = $1`, [BY])
    await removeSweeps(db, BY)
    await db.query(`DELETE FROM inventory_candidates WHERE key LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM sou_documents WHERE url LIKE $1`, [`${SITE}/%`])
  } finally {
    await db.end()
  }
})

const sweepOn = (category) => startSweep(db, { entity: ENTITY, category, by: BY })

// A Document the Sweep collected under a place, with the given text and address.
async function collect(sweep, { place = 'Service catalogue', url = `${SITE}/${++n}`, text = `Pagina ${n}` } = {}) {
  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place }] })
  return supplyDocument(db, { sweepId: sweep.id, place, url, file: 'page.txt', bytes: Buffer.from(text) })
}

const readOf = async (sweep, documentId) =>
  (await sweepChecklist(db, sweep.id)).flatMap((e) => e.documents).find((d) => d.id === documentId).read

test('a Document read whole is read for every later Sweep; one read in part, for its root only', async () => {
  const culture = await sweepOn('culture-sport-and-leisure')
  const small = await collect(culture, { text: 'Biblioteche civiche' })
  const large = await collect(culture, { text: 'DUP: Missione 5 cultura, Missione 12 sociale' })
  assert.equal(await readOf(culture, small.id), null)

  await markDocumentRead(db, { sweepId: culture.id, documentId: small.id, scope: 'whole' })
  await markDocumentRead(db, { sweepId: culture.id, documentId: large.id, scope: 'category' })
  assert.equal(await readOf(culture, small.id), 'whole')
  assert.equal(await readOf(culture, large.id), 'category')

  // The Sweep of another root collects the same unchanged texts.
  const social = await sweepOn('social-protection')
  await collect(social, { url: small.url, text: 'Biblioteche civiche' })
  await collect(social, { url: large.url, text: 'DUP: Missione 5 cultura, Missione 12 sociale' })
  assert.equal(await readOf(social, small.id), 'whole')
  assert.equal(await readOf(social, large.id), null)

  await assert.rejects(markDocumentRead(db, { sweepId: social.id, documentId: large.id, scope: 'most' }), /whole or category/)
})

test('the Mentions no Candidate holds yet are what Resolve has left to do', async () => {
  const sweep = await sweepOn('housing-and-urban-development')
  const page = await collect(sweep, { text: 'Case popolari e piano casa' })
  const [houses, plan] = await recordMentions(db, {
    sweepId: sweep.id,
    documentId: page.id,
    mentions: [{ wording: 'Case popolari' }, { wording: 'piano casa' }],
  })
  assert.deepEqual(
    (await openMentions(db, sweep.id)).map((m) => [m.wording, m.url]),
    [
      ['Case popolari', page.url],
      ['piano casa', page.url],
    ]
  )
  await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [{ key: `${TAG}-erp`, title: 'Edilizia residenziale pubblica', category: 'public-housing', verdict: 'provision', reason: 'Homes the Comune lets', mentions: [houses.id] }],
  })
  assert.deepEqual((await openMentions(db, sweep.id)).map((m) => m.id), [plan.id])
})

test('the places earlier Sweeps of an Entity looked in, with how each ended and what it gave', async () => {
  const culture = await sweepOn('culture-sport-and-leisure')
  const page = await collect(culture, { place: `${TAG} Topic pages`, text: 'Musei civici' })
  await closeChecklistEntry(db, { sweepId: culture.id, place: `${TAG} Topic pages`, outcome: 'read' })
  await addChecklistEntries(db, { sweepId: culture.id, entries: [{ place: `${TAG} Open data`, url: `${SITE}/opendata` }] })
  await closeChecklistEntry(db, { sweepId: culture.id, place: `${TAG} Open data`, outcome: 'unavailable', reason: 'The portal answers 503.' })

  const places = (await earlierPlaces(db, { entity: ENTITY })).filter((p) => p.place.startsWith(TAG))
  assert.deepEqual(
    places.map((p) => [p.place, p.url, p.sweeps.map((s) => [s.category, s.outcome, s.reason]), p.documents]),
    [
      [`${TAG} Open data`, `${SITE}/opendata`, [['culture-sport-and-leisure', 'unavailable', 'The portal answers 503.']], []],
      [`${TAG} Topic pages`, null, [['culture-sport-and-leisure', 'read', null]], [page.url]],
    ]
  )
})

test('a Sweep closes only once every Checklist entry is accounted for and every Edit decided', async () => {
  // A Sweep of its own: the others above leave entries open.
  const sweep = await startSweep(db, { entity: 'regione-lombardia', category: 'public-safety-and-justice', by: BY })
  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place: `${TAG} Welfare services` }] })
  await assert.rejects(approveSweep(db, { sweepId: sweep.id, by: BY }), new RegExp(`${TAG} Welfare services`))
  await closeChecklistEntry(db, { sweepId: sweep.id, place: `${TAG} Welfare services`, outcome: 'not-applicable', reason: 'Not this time.' })

  const [candidate] = await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [{ key: `${TAG}-custodi`, title: 'Polizia locale regionale', category: 'policing', verdict: 'provision', reason: 'A service the Comune runs' }],
  })
  const [edit] = await proposeEdits(db, { by: BY, sweepId: sweep.id, edits: [{ operation: 'create', candidate_id: candidate.id, confidence: 0.9 }] })
  await assert.rejects(approveSweep(db, { sweepId: sweep.id, by: BY }), /1 pending Edit/)
  await decideEdits(db, { ids: [edit.id], decision: 'rejected', by: BY })
  // A refused create is a correction: the Candidate says what it is instead,
  // or a later Sweep would propose it again.
  await assert.rejects(approveSweep(db, { sweepId: sweep.id, by: BY }), new RegExp(`${TAG}-custodi.*no record`))
  await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [{ key: `${TAG}-custodi`, verdict: 'other-entity', other_entity: 'Comune di Milano', reason: 'The Comune runs it', reopen: { user: 'The Comune runs it' } }],
  })
  assert.equal((await approveSweep(db, { sweepId: sweep.id, by: BY })).open, false)
})

test('an accepted Candidate left with no record may close the Sweep only while it waits for something', async () => {
  const sweep = await startSweep(db, { entity: 'regione-lombardia', category: 'public-safety-and-justice', by: BY })
  const accepted = { key: `${TAG}-protezione-civile`, title: 'Protezione civile regionale', category: 'policing', verdict: 'provision', reason: 'A service' }
  await recordCandidates(db, { sweepId: sweep.id, candidates: [accepted] })
  await assert.rejects(approveSweep(db, { sweepId: sweep.id, by: BY }), /protezione-civile.*no record/)
  await recordCandidates(db, { sweepId: sweep.id, candidates: [{ key: accepted.key, waiting_for: 'answer', waiting_on: 'Create it now?' }] })
  assert.equal((await approveSweep(db, { sweepId: sweep.id, by: BY })).open, false)
})

test("the command line prints a Document's text alone, to search a large one line by line", async () => {
  const sweep = await sweepOn('culture-sport-and-leisure')
  const page = await collect(sweep, { text: 'Missione 5\nTeatro alla Scala\nMissione 6' })
  const cli = fileURLToPath(new URL('./cli.mjs', import.meta.url))
  const result = spawnSync(process.execPath, [cli, 'documents', 'text', page.id, '--plain'], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout, 'Missione 5\nTeatro alla Scala\nMissione 6\n')
})

test('a tagline longer than a record takes is refused when the Candidate is recorded, not when its Edit is applied', async () => {
  const sweep = await sweepOn('culture-sport-and-leisure')
  const candidate = { key: `${TAG}-biblioteche`, title: 'Biblioteche civiche', category: 'libraries', verdict: 'provision', reason: 'Libraries the Comune runs' }
  await assert.rejects(recordCandidates(db, { sweepId: sweep.id, candidates: [{ ...candidate, tagline: 'x'.repeat(101) }] }), /tagline.*100/)
  const [stored] = await recordCandidates(db, { sweepId: sweep.id, candidates: [{ ...candidate, tagline: 'x'.repeat(100) }] })
  assert.equal(stored.tagline.length, 100)
})

test('a Sweep stays open while an approved Edit of it is not applied', async () => {
  const sweep = await startSweep(db, { entity: 'regione-lombardia', category: 'government-and-administration', by: BY })
  const [candidate] = await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [{ key: `${TAG}-urp`, title: 'Ufficio relazioni con il pubblico', category: 'transparency-and-integrity', verdict: 'provision', reason: 'An office citizens use' }],
  })
  const [edit] = await proposeEdits(db, { by: BY, sweepId: sweep.id, edits: [{ operation: 'create', candidate_id: candidate.id, confidence: 0.9 }] })
  await decideEdits(db, { ids: [edit.id], decision: 'approved', by: BY })
  await assert.rejects(approveSweep(db, { sweepId: sweep.id, by: BY }), /1 approved Edit not applied/)
})
