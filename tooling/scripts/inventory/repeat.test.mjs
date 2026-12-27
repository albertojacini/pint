/**
 * A Sweep repeated on the same Entity and root: it fetches its places again,
 * offers only new and changed Documents for reading, writes nothing when
 * nothing changed in the world, and says what changed since the last Sweep.
 * Runs against the local database, seeded (`pnpm db:reset`), and a web server
 * started here. Everything this file writes carries a tag unique to the run
 * and is removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { resolveTarget, connect } from '../db/target.mjs'
import { proposeEdits, decideEdits, applyEdits } from '../research/edits.mjs'
import {
  startSweep,
  approveSweep,
  addChecklistEntries,
  closeChecklistEntry,
  collectDocument,
  markDocumentRead,
  recordMentions,
  recordCandidates,
  openMentions,
  unreadDocuments,
  sinceLastSweep,
  sweepReport,
} from './store.mjs'
import { removeSweeps } from './test-fixtures.mjs'
import { approvalTable } from './approval.mjs'
import { startSite } from '../documents/test-site.mjs'

// Roots of this Entity no other test file sweeps: the files run at once.
const ENTITY = 'zona-1'
const TAG = `t${randomUUID().slice(0, 8)}`
const BY = `test:${TAG}`
const PLACE = `${TAG} Service catalogue`

let db
let site

before(async () => {
  db = await connect(resolveTarget({ prod: false }))
  site = await startSite()
})

after(async () => {
  try {
    await db.query(`DELETE FROM gov_provisions WHERE slug LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM research_edits WHERE proposed_by = $1`, [BY])
    await removeSweeps(db, BY)
    await db.query(`DELETE FROM inventory_candidates WHERE key LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM sou_documents WHERE url LIKE $1`, [`${site.url}/%`])
    // The test site's Publisher, once no other file's Documents are on it (checklist.test.mjs uses the site too).
    await db.query(`DELETE FROM sou_publishers p WHERE $1 = ANY(hosts) AND NOT EXISTS (SELECT 1 FROM sou_documents d WHERE d.publisher_id = p.id)`, ['127.0.0.1'])
  } finally {
    site.close()
    await db.end()
  }
})

const page = (...things) => `<html><body><h1>Servizi</h1>${things.map((t) => `<p>${t}</p>`).join('')}</body></html>`
const count = async (sql, values) => (await db.query(sql, values)).rows[0].n

// What a Sweep has written to the inventory, for comparing before and after.
async function written(url) {
  return {
    documents: await count(`SELECT count(*)::int AS n FROM sou_documents WHERE url = $1`, [url]),
    mentions: await count(`SELECT count(*)::int AS n FROM inventory_mentions m JOIN sou_documents d ON d.id = m.document_id WHERE d.url = $1`, [url]),
    candidates: (await db.query(`SELECT key, updated_at FROM inventory_candidates WHERE key LIKE $1 ORDER BY key`, [`${TAG}-%`])).rows,
    edits: await count(`SELECT count(*)::int AS n FROM research_edits WHERE proposed_by = $1`, [BY]),
  }
}

// One Sweep of the root through to its approval, as the skill runs it: fetch
// the place, read what is unread (`read` gives the Mentions of a Document by
// its text), resolve the open Mentions into accepted Provisions, create them.
async function sweep(category, url, read) {
  const s = await startSweep(db, { entity: ENTITY, category, by: BY })
  await addChecklistEntries(db, { sweepId: s.id, entries: [{ place: PLACE, url }] })
  await collectDocument(db, { sweepId: s.id, place: PLACE, url })
  for (const d of await unreadDocuments(db, s.id)) {
    await recordMentions(db, { sweepId: s.id, documentId: d.id, mentions: read(d) })
    await markDocumentRead(db, { sweepId: s.id, documentId: d.id, scope: 'whole' })
  }
  await closeChecklistEntry(db, { sweepId: s.id, place: PLACE, outcome: 'read' })
  for (const m of await openMentions(db, s.id)) {
    const [c] = await recordCandidates(db, {
      sweepId: s.id,
      candidates: [{ key: `${TAG}-${m.wording.toLowerCase().replaceAll(' ', '-')}`, title: m.wording, category, verdict: 'provision', reason: 'A service', mentions: [m.id] }],
    })
    if (!c.provision_id) {
      const [edit] = await proposeEdits(db, { by: BY, sweepId: s.id, edits: [{ operation: 'create', candidate_id: c.id, confidence: 0.9 }] })
      await decideEdits(db, { ids: [edit.id], decision: 'approved', by: BY })
      await applyEdits(db, { ids: [edit.id] })
    }
  }
  return s
}

const mentionsOf = (...wordings) => () => wordings.map((wording) => ({ wording }))

test('a repeated Sweep with nothing changed in the world reads nothing and writes nothing', async () => {
  const url = `${site.url}/${TAG}-tributi`
  site.serve(new URL(url).pathname, page('Sportello tributi', 'Rateizzazione'))
  const first = await sweep('government-and-administration', url, mentionsOf('Sportello tributi', 'Rateizzazione'))
  await approveSweep(db, { sweepId: first.id, by: BY })
  const before = await written(url)

  const again = await startSweep(db, { entity: ENTITY, category: 'government-and-administration', by: BY })
  await addChecklistEntries(db, { sweepId: again.id, entries: [{ place: PLACE, url }] })
  const document = await collectDocument(db, { sweepId: again.id, place: PLACE, url })
  assert.equal(document.change, 'unchanged')
  assert.deepEqual(await unreadDocuments(db, again.id), [])
  assert.deepEqual(await openMentions(db, again.id), [])
  await closeChecklistEntry(db, { sweepId: again.id, place: PLACE, outcome: 'read' })

  assert.deepEqual(await written(url), before)
  const since = await sinceLastSweep(db, again.id)
  assert.equal(since.previous.id, first.id)
  assert.deepEqual(
    [since.documents.new, since.documents.changed, since.documents.not_collected, since.candidates.recorded, since.candidates.changed, since.edits, since.no_longer_seen],
    [[], [], [], [], [], [], []]
  )
  assert.equal((await approveSweep(db, { sweepId: again.id, by: BY })).open, false)
})

test('a changed page is offered for reading again; a record its new text no longer names is listed, with no Edit', async () => {
  const url = `${site.url}/${TAG}-salute`
  site.serve(new URL(url).pathname, page('Consultorio', 'Medicina scolastica'))
  const first = await sweep('social-protection', url, mentionsOf('Consultorio', 'Medicina scolastica'))
  await approveSweep(db, { sweepId: first.id, by: BY })

  // The world changed: one service is gone from the page, another is new.
  site.serve(new URL(url).pathname, page('Consultorio', 'Sportello psicologico'))
  const offered = []
  const again = await sweep('social-protection', url, (d) => {
    offered.push(d.id)
    return mentionsOf('Consultorio', 'Sportello psicologico')()
  })

  assert.equal(offered.length, 1)
  const since = await sinceLastSweep(db, again.id)
  assert.equal(since.previous.id, first.id)
  assert.deepEqual(since.documents.changed.map((d) => [d.id, d.url]), [[offered[0], url]])
  assert.deepEqual(since.candidates.recorded.map((c) => c.title), ['Sportello psicologico'])
  assert.deepEqual(since.edits.map((e) => [e.operation, e.state, e.title]), [['create', 'applied', 'Sportello psicologico']])
  assert.deepEqual(since.no_longer_seen.map((r) => [r.title, r.table, r.candidate.key]), [['Medicina scolastica', 'gov_provisions', `${TAG}-medicina-scolastica`]])

  const table = await approvalTable(db, again.id)
  assert.deepEqual(table.no_longer_seen.map((r) => r.title), ['Medicina scolastica'])
  assert.deepEqual(table.edits, [])
  assert.deepEqual(table.since.documents.changed.map((d) => d.url), [url])
  const report = await sweepReport(db, again.id)
  assert.deepEqual(report.since.no_longer_seen.map((r) => r.title), ['Medicina scolastica'])
})

test('the first Sweep of a root has nothing to compare with', async () => {
  const url = `${site.url}/${TAG}-scuole`
  site.serve(new URL(url).pathname, page('Refezione scolastica'))
  const first = await sweep('housing-and-urban-development', url, mentionsOf('Refezione scolastica'))
  const since = await sinceLastSweep(db, first.id)
  assert.equal(since.previous, null)
  assert.deepEqual(since.documents.new.map((d) => d.url), [url])
  assert.deepEqual(since.candidates.recorded.map((c) => c.title), ['Refezione scolastica'])
})

test("the report keeps the root's Candidates apart from those left for other roots' Sweeps", async () => {
  const url = `${site.url}/${TAG}-lavoro`
  site.serve(new URL(url).pathname, page('Centro per l\'impiego', 'Biblioteca'))
  const s = await startSweep(db, { entity: ENTITY, category: 'defence-and-foreign-affairs', by: BY })
  await addChecklistEntries(db, { sweepId: s.id, entries: [{ place: PLACE, url }] })
  const d = await collectDocument(db, { sweepId: s.id, place: PLACE, url })
  const [job, library] = await recordMentions(db, { sweepId: s.id, documentId: d.id, mentions: [{ wording: 'Centro per l\'impiego' }, { wording: 'Biblioteca' }] })
  await recordCandidates(db, {
    sweepId: s.id,
    candidates: [
      { key: `${TAG}-cpi`, title: 'Centro per l\'impiego', category: 'defence-and-foreign-affairs', verdict: 'other-entity', other_entity: 'Regione Lombardia', reason: 'Run by the Region', mentions: [job.id] },
      { key: `${TAG}-biblioteca`, title: 'Biblioteca', category: 'libraries', waiting_for: 'first-look', mentions: [library.id] },
    ],
  })

  const report = await sweepReport(db, s.id)
  assert.deepEqual(report.candidates.map((c) => c.key), [`${TAG}-cpi`])
  assert.deepEqual(report.first_look, { 'culture-sport-and-leisure': 1 })
  assert.deepEqual(report.counts.waiting['first-look'], 0)
})
