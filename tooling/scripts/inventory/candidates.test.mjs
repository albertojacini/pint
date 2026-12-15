/**
 * Mentions read in a Sweep's Documents, and the Candidates they become. Runs
 * against the local database, seeded (`pnpm db:reset`); no network. Every
 * Sweep is started by a name unique to this run, every Candidate key and
 * Document address carries it, and all of it is removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { resolveTarget, connect } from '../db/target.mjs'
import { startSweep, addChecklistEntries, supplyDocument, recordMentions, recordCandidates, findCandidates, sweepReport } from './store.mjs'

// Not the Entity and Category pairs of store.test.mjs and checklist.test.mjs,
// which run at the same time.
const ENTITY = 'comune-di-milano'
const TAG = `t${randomUUID().slice(0, 8)}`
const BY = `test:${TAG}`
const SITE = `https://www.comune.milano.it/${TAG}`

let db
let n = 0
// A Candidate key unique to this run of the file.
const key = (name) => `${TAG}-${name}-${++n}`

before(async () => {
  db = await connect(resolveTarget({ prod: false }))
})

after(async () => {
  try {
    await db.query(`DELETE FROM inventory_sweeps WHERE started_by = $1`, [BY])
    await db.query(`DELETE FROM inventory_candidates WHERE key LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM sou_documents WHERE url LIKE $1`, [`${SITE}/%`])
  } finally {
    await db.end()
  }
})

// Tests on the same root share its open Sweep; those that read the whole report have a root of their own.
const sweepOn = (category) => startSweep(db, { entity: ENTITY, category, by: BY })

// A Document the Sweep collected, with the given text, under a place of its Checklist.
async function collect(sweep, text, place = 'Service catalogue') {
  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place }] })
  return supplyDocument(db, { sweepId: sweep.id, place, url: `${SITE}/${++n}`, file: 'page.txt', bytes: Buffer.from(text) })
}

test('a Mention is a wording in one Document, kept as found; a repeat is skipped', async () => {
  const sweep = await sweepOn('energy-and-utilities')
  const document = await collect(sweep, 'Il teleriscaldamento A2A serve 200.000 famiglie. Bonus idrico.')
  const first = await recordMentions(db, {
    sweepId: sweep.id,
    documentId: document.id,
    mentions: [{ wording: 'teleriscaldamento A2A', context: 'Il teleriscaldamento A2A serve 200.000 famiglie.' }],
  })
  const again = await recordMentions(db, {
    sweepId: sweep.id,
    documentId: document.id,
    mentions: [{ wording: 'teleriscaldamento A2A', context: 'Something else' }, { wording: 'Bonus idrico' }],
  })
  assert.deepEqual(
    again.map((m) => [m.wording, m.context]),
    [
      ['teleriscaldamento A2A', 'Il teleriscaldamento A2A serve 200.000 famiglie.'],
      ['Bonus idrico', null],
    ]
  )
  assert.equal(again[0].id, first[0].id)
  assert.equal('kind' in again[0], false)
})

test('a Sweep reads only the Documents it collected', async () => {
  const sweep = await sweepOn('energy-and-utilities')
  const other = await sweepOn('government-and-administration')
  const document = await collect(other, 'Protezione civile: piano neve.')
  await assert.rejects(
    recordMentions(db, { sweepId: sweep.id, documentId: document.id, mentions: [{ wording: 'piano neve' }] }),
    /not collected/
  )
  await assert.rejects(recordMentions(db, { sweepId: other.id, documentId: document.id, mentions: [{ wording: ' ' }] }), /wording/)
})

test('a Candidate has a Verdict with its reason, something it waits for, or both; never neither', async () => {
  const sweep = await sweepOn('energy-and-utilities')
  const record = (candidate) => recordCandidates(db, { sweepId: sweep.id, candidates: [{ title: 'Teleriscaldamento', category: 'heating', ...candidate }] })
  await assert.rejects(record({ key: key('neither') }), /no Verdict and does not say what it waits for/)
  await assert.rejects(record({ key: key('no-reason'), verdict: 'provision' }), /reason/)
  await assert.rejects(record({ key: key('bad'), verdict: 'maybe', reason: 'x' }), /verdict "maybe"/)
  await assert.rejects(record({ key: key('elsewhere'), verdict: 'other-entity', reason: 'Run by A2A' }), /name it/)

  const k = key('teleriscaldamento')
  const [both] = await record({
    key: k,
    verdict: 'provision',
    reason: 'A service with its own page',
    waiting_for: 'document',
    waiting_on: 'Carta dei servizi A2A',
  })
  assert.deepEqual(
    [both.verdict, both.reason, both.waiting_for, both.waiting_on],
    ['provision', 'A service with its own page', 'document', 'Carta dei servizi A2A']
  )
  const [other] = await record({ key: key('a2a'), verdict: 'other-entity', reason: 'A2A runs it', other_entity: 'A2A S.p.A.' })
  assert.equal(other.other_entity, 'A2A S.p.A.')
})

test('a waiting Candidate says which of the three it waits for, with the place or the question', async () => {
  const sweep = await sweepOn('energy-and-utilities')
  const record = (candidate) => recordCandidates(db, { sweepId: sweep.id, candidates: [{ title: 'Bonus idrico', category: 'water-supply', ...candidate }] })
  await assert.rejects(record({ key: key('x'), waiting_for: 'luck' }), /waiting_for "luck"/)
  await assert.rejects(record({ key: key('x'), waiting_for: 'document' }), /name the place/)
  await assert.rejects(record({ key: key('x'), waiting_for: 'answer' }), /question/)
  const [look] = await record({ key: key('look'), waiting_for: 'first-look' })
  const [answer] = await record({ key: key('answer'), waiting_for: 'answer', waiting_on: "The Comune's or MM's?" })
  assert.deepEqual([look.waiting_for, look.waiting_on, look.verdict], ['first-look', null, null])
  assert.deepEqual([answer.waiting_for, answer.waiting_on], ['answer', "The Comune's or MM's?"])
})

test('recording a Candidate again by its key updates it, keeps what is left out, and never duplicates it', async () => {
  const sweep = await sweepOn('energy-and-utilities')
  const k = key('bonus-idrico')
  const [waiting] = await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [{ key: k, title: 'Bonus idrico', category: 'water-supply', tagline: 'Sconto in bolletta', waiting_for: 'first-look' }],
  })
  const [judged] = await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [{ key: k, verdict: 'provision', reason: 'A benefit with its own rules' }],
  })
  assert.equal(judged.id, waiting.id)
  assert.equal(judged.key, k)
  assert.deepEqual([judged.title, judged.tagline, judged.category.key], ['Bonus idrico', 'Sconto in bolletta', 'water-supply'])
  // A Verdict given alone ends the wait.
  assert.deepEqual([judged.verdict, judged.waiting_for], ['provision', null])
  assert.equal((await findCandidates(db, { entity: ENTITY, key: k })).length, 1)
  await assert.rejects(recordCandidates(db, { sweepId: sweep.id, candidates: [{ key: key('new'), waiting_for: 'first-look' }] }), /title and a category/)
})

test('one Mention can back a Provision and an Initiative of the same name', async () => {
  const sweep = await sweepOn('energy-and-utilities')
  const document = await collect(sweep, 'Il nuovo depuratore di Nosedo entrerà in funzione nel 2027.')
  const [mention] = await recordMentions(db, { sweepId: sweep.id, documentId: document.id, mentions: [{ wording: 'depuratore di Nosedo' }] })
  const both = await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [
      { key: key('depuratore'), title: 'Depuratore di Nosedo', category: 'sewerage', verdict: 'provision', reason: 'The plant citizens rely on', mentions: [mention.id] },
      { key: key('nuovo-depuratore'), title: 'Nuovo depuratore di Nosedo', category: 'sewerage', verdict: 'initiative', reason: 'The works to build it, due 2027', mentions: [mention.id] },
    ],
  })
  assert.deepEqual(
    both.map((c) => [c.verdict, c.mentions.map((m) => [m.wording, m.url])]),
    [
      ['provision', [['depuratore di Nosedo', document.url]]],
      ['initiative', [['depuratore di Nosedo', document.url]]],
    ]
  )
})

test('Candidates are found by key, by wording ignoring case, and by external id, rejected ones included', async () => {
  const sweep = await sweepOn('energy-and-utilities')
  const k = key('fontanelle')
  const cup = `B41${TAG}`
  await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [
      { key: k, title: `Vedovelle ${TAG}`, names: [`Fontanelle ${TAG}`], category: 'water-supply', verdict: 'neither', reason: 'Street furniture', external_ids: { cup } },
    ],
  })
  const found = (filter) => findCandidates(db, { entity: ENTITY, ...filter }).then((cs) => cs.map((c) => c.key))
  assert.deepEqual(await found({ key: k }), [k])
  assert.deepEqual(await found({ text: `FONTANELLE ${TAG.toUpperCase()}` }), [k])
  assert.deepEqual(await found({ text: `vedovelle ${TAG}` }), [k])
  assert.deepEqual(await found({ externalId: cup }), [k])
  assert.deepEqual(await found({ text: `Fontanella ${TAG}` }), [])
})

test('Candidates are listed by root Category and by what they wait for', async () => {
  const sweep = await sweepOn('energy-and-utilities')
  const [heat, water, gas] = [key('heat'), key('water'), key('gas')]
  await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [
      { key: heat, title: 'Heat', category: 'heating', waiting_for: 'answer', waiting_on: 'Is it the Comune’s?' },
      { key: water, title: 'Water', category: 'water-supply', waiting_for: 'first-look' },
      { key: gas, title: 'Gas', category: 'electricity-and-gas', verdict: 'neither', reason: 'A market' },
    ],
  })
  const mine = (cs) => cs.map((c) => c.key).filter((k) => [heat, water, gas].includes(k)).sort()
  assert.deepEqual(mine(await findCandidates(db, { entity: ENTITY, category: 'energy-and-utilities' })), [gas, heat, water].sort())
  assert.deepEqual(mine(await findCandidates(db, { entity: ENTITY, waitingFor: 'answer' })), [heat])
  assert.deepEqual(mine(await findCandidates(db, { entity: ENTITY, category: 'energy-and-utilities', waitingFor: 'first-look' })), [water])
  assert.deepEqual(mine(await findCandidates(db, { entity: ENTITY, category: 'transport-and-infrastructure' })), [])
})

test("a thing under another root is kept waiting for that root's Sweep, and visible to it", async () => {
  const sweep = await sweepOn('energy-and-utilities')
  const k = key('partecipazione-a2a')
  const stake = { key: k, title: 'Partecipazione in A2A', category: 'public-holdings' }
  await assert.rejects(
    recordCandidates(db, { sweepId: sweep.id, candidates: [{ ...stake, verdict: 'provision', reason: 'An owned company' }] }),
    /under Finance.*first-look/
  )
  await recordCandidates(db, { sweepId: sweep.id, candidates: [{ ...stake, waiting_for: 'first-look' }] })
  const forFinance = await findCandidates(db, { entity: ENTITY, category: 'finance', waitingFor: 'first-look' })
  assert.deepEqual(forFinance.filter((c) => c.key === k).map((c) => [c.title, c.category.key]), [['Partecipazione in A2A', 'public-holdings']])
})

test('recording the same Mentions and Candidates again writes nothing', async () => {
  const sweep = await sweepOn('energy-and-utilities')
  const document = await collect(sweep, 'Area B e teleriscaldamento.')
  const mentions = [{ wording: 'teleriscaldamento' }]
  const [mention] = await recordMentions(db, { sweepId: sweep.id, documentId: document.id, mentions })
  const candidates = [
    { key: key('tlr'), title: 'Teleriscaldamento', names: ['TLR'], category: 'heating', verdict: 'provision', reason: 'A network', first_named_on: '2024-03-01', external_ids: { a: '1', b: '2' }, mentions: [mention.id] },
  ]
  await recordCandidates(db, { sweepId: sweep.id, candidates })
  const { log } = await sweepReport(db, sweep.id)
  await recordMentions(db, { sweepId: sweep.id, documentId: document.id, mentions })
  await recordCandidates(db, { sweepId: sweep.id, candidates })
  assert.equal((await sweepReport(db, sweep.id)).log.length, log.length)
})

test('the report shows Mentions per Document and the Candidates the Sweep judged or left waiting, with why', async () => {
  const sweep = await sweepOn('public-safety-and-justice')
  const plan = await collect(sweep, 'Piano neve e Polizia locale.', 'Civil protection')
  const empty = await collect(sweep, 'Nulla.', 'Press')
  const [snow, police] = await recordMentions(db, { sweepId: sweep.id, documentId: plan.id, mentions: [{ wording: 'Piano neve' }, { wording: 'Polizia locale' }] })
  const [pianoNeve, polizia, stake] = [key('piano-neve'), key('polizia-locale'), key('stake')]
  await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [
      { key: pianoNeve, title: 'Piano neve', category: 'civil-protection', verdict: 'provision', reason: 'A standing plan', mentions: [snow.id] },
      { key: polizia, title: 'Polizia locale', category: 'policing', waiting_for: 'answer', waiting_on: 'A service or the body itself?', mentions: [police.id] },
      { key: stake, title: 'Partecipazione SEA', category: 'public-holdings', waiting_for: 'first-look' },
    ],
  })
  // Recorded again unchanged: not a second line, not a second row.
  await recordCandidates(db, { sweepId: sweep.id, candidates: [{ key: pianoNeve, verdict: 'provision', reason: 'A standing plan' }] })

  const report = await sweepReport(db, sweep.id)
  assert.deepEqual(
    report.mentions.map((d) => [d.url, d.mentions]),
    [
      [plan.url, 2],
      [empty.url, 0],
    ]
  )
  assert.deepEqual(
    report.candidates.map((c) => [c.key, c.category.key, c.verdict, c.reason, c.waiting_for, c.waiting_on]),
    [
      [pianoNeve, 'civil-protection', 'provision', 'A standing plan', null, null],
      [polizia, 'policing', null, null, 'answer', 'A service or the body itself?'],
    ]
  )
  // The stake is under Finance: counted for that root's Sweep, not listed here.
  assert.deepEqual(report.first_look, { finance: 1 })
  assert.deepEqual(report.counts, {
    judged: { provision: 1, initiative: 0, neither: 0, 'other-entity': 0 },
    waiting: { 'first-look': 0, document: 0, answer: 1 },
  })
  assert.deepEqual(
    report.log.map((l) => l.action).filter((a) => !a.startsWith('checklist') && !a.startsWith('document')),
    ['sweep.started', 'mentions.recorded', 'candidate.recorded', 'candidate.recorded', 'candidate.recorded']
  )
})

test('a status is refused on a Candidate not judged a Provision or an Initiative', async () => {
  const sweep = await sweepOn('energy-and-utilities')
  const base = { title: 'Teleriscaldamento privato', category: 'heating', reason: 'Run by a company' }
  await assert.rejects(recordCandidates(db, { sweepId: sweep.id, candidates: [{ ...base, key: key('neither'), verdict: 'neither', status: 'active' }] }), /status.*Provision or an Initiative/)
  await assert.rejects(
    recordCandidates(db, { sweepId: sweep.id, candidates: [{ ...base, key: key('waiting'), waiting_for: 'answer', waiting_on: 'Whose is it?', status: 'active' }] }),
    /status.*Provision or an Initiative/
  )
})
