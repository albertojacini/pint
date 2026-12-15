/**
 * A Verdict is reopened only by a changed Document or by the user (issue #33,
 * "Idempotency"). Runs against the local database, seeded (`pnpm db:reset`);
 * no network. The file makes an Entity of its own, so it shares no Sweep with
 * the other files, and removes it and everything it wrote at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { resolveTarget, connect } from '../db/target.mjs'
import { insert } from '../db/sql.mjs'
import {
  startSweep,
  approveSweep,
  addChecklistEntries,
  closeChecklistEntry,
  supplyDocument,
  recordMentions,
  recordCandidates,
  sweepReport,
} from './store.mjs'

const TAG = `t${randomUUID().slice(0, 8)}`
const BY = `test:${TAG}`
const SITE = `https://${TAG}.example.test`

let db
let entity
let n = 0
const key = (name) => `${TAG}-${name}-${++n}`

before(async () => {
  db = await connect(resolveTarget({ prod: false }))
  entity = await insert(db, 'gov_entities', { name: `Comune di ${TAG}`, slug: `comune-di-${TAG}`, language: 'it-IT', type: 'city' })
})

after(async () => {
  try {
    await db.query(`DELETE FROM inventory_sweeps WHERE started_by = $1`, [BY])
    await db.query(`DELETE FROM inventory_candidates WHERE entity_id = $1`, [entity.id])
    await db.query(`DELETE FROM sou_documents WHERE url LIKE $1`, [`${SITE}/%`])
    await db.query(`DELETE FROM sou_publishers WHERE $1 = ANY(hosts)`, [`${TAG}.example.test`])
    await db.query(`DELETE FROM gov_entities WHERE id = $1`, [entity.id])
  } finally {
    await db.end()
  }
})

const sweepOn = (category) => startSweep(db, { entity: entity.slug, category, by: BY })

async function collect(sweep, path, text) {
  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place: 'Service catalogue' }] })
  return supplyDocument(db, { sweepId: sweep.id, place: 'Service catalogue', url: `${SITE}/${path}`, file: 'page.txt', bytes: Buffer.from(text) })
}

// A Candidate of the Sweep judged with `verdict`, held by a Mention of a Document it collected.
async function judged(sweep, verdict) {
  const document = await collect(sweep, `${++n}`, `Il Fondo affitti aiuta le famiglie. ${n}`)
  const [mention] = await recordMentions(db, { sweepId: sweep.id, documentId: document.id, mentions: [{ wording: 'Fondo affitti' }] })
  const [c] = await recordCandidates(db, {
    sweepId: sweep.id,
    candidates: [{ key: key('fondo-affitti'), title: 'Fondo affitti', category: sweep.category.key, verdict, reason: 'First judged', mentions: [mention.id] }],
  })
  return c
}

const rejudge = (sweep, c, fields) =>
  recordCandidates(db, { sweepId: sweep.id, candidates: [{ key: c.key, verdict: 'neither', reason: 'A private service', ...fields }] })

test('changing a Verdict with no reason to reopen it is refused; the same Verdict with a new reason is not a reopening', async () => {
  const sweep = await sweepOn('economy')
  const c = await judged(sweep, 'provision')
  await assert.rejects(rejudge(sweep, c), /Verdict.*provision.*reopen/s)
  const [same] = await recordCandidates(db, { sweepId: sweep.id, candidates: [{ key: c.key, verdict: 'provision', reason: 'Run by the Comune' }] })
  assert.equal(same.reason, 'Run by the Comune')
})

test('the user reopens a Verdict, and the log says so', async () => {
  const sweep = await sweepOn('economy')
  const c = await judged(sweep, 'provision')
  await assert.rejects(rejudge(sweep, c, { reopen: { user: ' ' } }), /reopen/)
  const [reopened] = await rejudge(sweep, c, { reopen: { user: 'It is run by a private company' } })
  assert.equal(reopened.verdict, 'neither')
  const line = (await sweepReport(db, sweep.id)).log.findLast((l) => l.detail.candidate_id === c.id)
  assert.deepEqual(line.detail.reopened, { user: 'It is run by a private company' })
  assert.match(line.message, /reopened by the user: It is run by a private company/)
})

test('a Document reopens a Verdict only when this Sweep found it new or changed', async () => {
  // An approved Sweep of the root collected the page; the next one finds it unchanged, then changed.
  const first = await sweepOn('finance')
  await collect(first, 'bilancio', 'Il bilancio finanzia il Bonus famiglie.')
  await closeChecklistEntry(db, { sweepId: first.id, place: 'Service catalogue', outcome: 'read' })
  await approveSweep(db, { sweepId: first.id, by: BY })

  const sweep = await sweepOn('finance')
  const c = await judged(sweep, 'neither')
  const unchanged = await collect(sweep, 'bilancio', 'Il bilancio finanzia il Bonus famiglie.')
  assert.equal(unchanged.change, 'unchanged')
  const reopenBy = (document) => recordCandidates(db, { sweepId: sweep.id, candidates: [{ key: c.key, verdict: 'provision', reason: 'Now run by the Comune', reopen: { document: document.id } }] })
  await assert.rejects(reopenBy(unchanged), /unchanged/)

  const elsewhere = await collect(await sweepOn('labour'), `${++n}`, 'Il Comune gestisce ora il Bonus famiglie.')
  await assert.rejects(reopenBy(elsewhere), /not collected by Sweep/)

  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place: 'Budget' }] })
  const changed = await supplyDocument(db, { sweepId: sweep.id, place: 'Budget', url: `${SITE}/bilancio`, file: 'page.txt', bytes: Buffer.from('Il Comune gestisce ora il Bonus famiglie.') })
  assert.equal(changed.change, 'changed')
  const [reopened] = await reopenBy(changed)
  assert.equal(reopened.verdict, 'provision')
  const line = (await sweepReport(db, sweep.id)).log.findLast((l) => l.detail.candidate_id === c.id)
  assert.deepEqual(line.detail.reopened, { document: changed.id })
})
