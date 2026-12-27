/**
 * A Sweep's Checklist and the Documents collected under it. Runs against the
 * local database, seeded (`pnpm db:reset`), and a web server started here: no
 * outside network. Every Sweep is started by a name unique to this run, and it
 * and the Documents of the test site are removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { promisify } from 'node:util'
import { resolveTarget, connect } from '../db/target.mjs'
import { inTransaction } from '../db/sql.mjs'
import { startSite, PAGE, PAGE_TEXT } from '../documents/test-site.mjs'
import {
  startSweep,
  approveSweep,
  addChecklistEntries,
  closeChecklistEntry,
  sweepChecklist,
  collectDocument,
  supplyDocument,
  documentText,
  sweepReport,
} from './store.mjs'
import { removeSweeps } from './test-fixtures.mjs'

// Not the Entities and Categories of store.test.mjs, which runs at the same time.
const ENTITY = 'zona-1'
const BY = `test:${randomUUID().slice(0, 8)}`

let db
let site

before(async () => {
  db = await connect(resolveTarget({ prod: false }))
  site = await startSite()
})

after(async () => {
  try {
    await removeSweeps(db, BY)
    await db.query(`DELETE FROM sou_documents WHERE url LIKE $1`, [`${site.url}/%`])
    // The test site's Publisher, once no other file's Documents are on it (repeat.test.mjs uses the site too).
    await db.query(`DELETE FROM sou_publishers p WHERE $1 = ANY(hosts) AND NOT EXISTS (SELECT 1 FROM sou_documents d WHERE d.publisher_id = p.id)`, ['127.0.0.1'])
  } finally {
    site.close()
    await db.end()
  }
})

// Every test gets its own Sweep: one root Category per test.
const sweepOn = (category) => startSweep(db, { entity: ENTITY, category, by: BY })

test('a Checklist entry is added once, at the start or as the Sweep goes', async () => {
  const sweep = await sweepOn('transport-and-infrastructure')
  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place: 'Service catalogue', url: `${site.url}/area-c` }] })
  const checklist = await addChecklistEntries(db, {
    sweepId: sweep.id,
    entries: [{ place: 'Service catalogue' }, { place: 'Programme of public works' }],
  })
  assert.deepEqual(
    checklist.map((e) => [e.place, e.url, e.outcome]),
    [
      ['Service catalogue', `${site.url}/area-c`, null],
      ['Programme of public works', null, null],
    ]
  )
})

test('an entry ends as read, unavailable with its reason, or not applicable with its reason', async () => {
  const sweep = await sweepOn('education')
  await addChecklistEntries(db, {
    sweepId: sweep.id,
    entries: [{ place: 'Schools' }, { place: 'Nurseries' }, { place: 'University' }],
  })
  await closeChecklistEntry(db, { sweepId: sweep.id, place: 'Schools', outcome: 'read' })
  await assert.rejects(closeChecklistEntry(db, { sweepId: sweep.id, place: 'Nurseries', outcome: 'unavailable' }), /reason/)
  await assert.rejects(closeChecklistEntry(db, { sweepId: sweep.id, place: 'Nurseries', outcome: 'skipped', reason: 'x' }), /Outcome/)
  await closeChecklistEntry(db, { sweepId: sweep.id, place: 'Nurseries', outcome: 'unavailable', reason: 'The site answers 500.' })
  await closeChecklistEntry(db, { sweepId: sweep.id, place: 'University', outcome: 'not-applicable', reason: 'A Comune runs no university.' })
  await assert.rejects(closeChecklistEntry(db, { sweepId: sweep.id, place: 'Library', outcome: 'read' }), /No Checklist entry/)

  assert.deepEqual(
    (await sweepChecklist(db, sweep.id)).map((e) => [e.place, e.outcome, e.reason]),
    [
      ['Schools', 'read', null],
      ['Nurseries', 'unavailable', 'The site answers 500.'],
      ['University', 'not-applicable', 'A Comune runs no university.'],
    ]
  )
})

test('an approved Sweep takes no more entries', async () => {
  const sweep = await sweepOn('labour')
  await approveSweep(db, { sweepId: sweep.id, by: BY })
  await assert.rejects(addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place: 'Job centres' }] }), /approved/)
})

test('a page is fetched as a browser would and stored as text under its entry, with how it was obtained', async () => {
  const sweep = await sweepOn('health')
  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place: 'Area C', url: `${site.url}/area-c` }] })
  const document = await collectDocument(db, { sweepId: sweep.id, place: 'Area C', url: `${site.url}/area-c` })
  assert.equal(document.change, 'new')
  assert.equal(document.obtained, 'fetched')
  assert.equal(document.type, 'html')
  assert.equal(document.title, 'Area C – Comune')

  const stored = await documentText(db, document.id)
  assert.equal(stored.text, PAGE_TEXT)

  const [entry] = await sweepChecklist(db, sweep.id)
  assert.deepEqual(
    entry.documents.map((d) => [d.id, d.change]),
    [[document.id, 'new']]
  )
})

test('a PDF is stored as its text', async () => {
  const sweep = await sweepOn('finance')
  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place: 'Budget' }] })
  const document = await collectDocument(db, { sweepId: sweep.id, place: 'Budget', url: `${site.url}/bilancio.pdf` })
  assert.equal(document.type, 'pdf')
  assert.match((await documentText(db, document.id)).text, /Programma triennale delle opere pubbliche/)
})

test('fetching unchanged text stores nothing; changed text is a new Document and the old one stays', async () => {
  const sweep = await sweepOn('environment')
  const url = `${site.url}/parks`
  site.serve('/parks', '<html><body><h1>Parchi</h1><p>Parco Sempione</p></body></html>')
  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place: 'Parks' }, { place: 'Green areas' }] })

  const first = await collectDocument(db, { sweepId: sweep.id, place: 'Parks', url })
  assert.equal(first.change, 'new')

  // Only the markup changed: the extracted text is the same.
  site.serve('/parks', '<html><body class="new-banner"><div><h1>Parchi</h1></div><p><b>Parco</b> Sempione</p></body></html>')
  const again = await collectDocument(db, { sweepId: sweep.id, place: 'Green areas', url })
  assert.equal(again.change, 'unchanged')
  assert.equal(again.id, first.id)

  site.serve('/parks', '<html><body><h1>Parchi</h1><p>Parco Sempione</p><p>Parco Nord</p></body></html>')
  const changed = await collectDocument(db, { sweepId: sweep.id, place: 'Parks', url })
  assert.equal(changed.change, 'changed')
  assert.notEqual(changed.id, first.id)
  assert.equal((await documentText(db, first.id)).text, 'Parchi\nParco Sempione')
  assert.equal((await documentText(db, changed.id)).text, 'Parchi\nParco Sempione\nParco Nord')

  const checklist = await sweepChecklist(db, sweep.id)
  assert.deepEqual(
    checklist.map((e) => [e.place, e.documents.map((d) => [d.id, d.change])]),
    [
      ['Parks', [[first.id, 'new'], [changed.id, 'changed']]],
      ['Green areas', [[first.id, 'unchanged']]],
    ]
  )
})

test('a fetch that fails stores nothing and says how the address answered', async () => {
  const sweep = await sweepOn('economy')
  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place: 'Markets' }] })
  await assert.rejects(collectDocument(db, { sweepId: sweep.id, place: 'Markets', url: `${site.url}/missing` }), /404/)
  const [entry] = await sweepChecklist(db, sweep.id)
  assert.deepEqual(entry.documents, [])
  const { log } = await sweepReport(db, sweep.id)
  assert.equal(log.at(-1).action, 'document.failed')
  // Inside a caller's transaction, the failure's log line would be rolled back with it: refused.
  await assert.rejects(
    inTransaction(db, () => collectDocument(db, { sweepId: sweep.id, place: 'Markets', url: `${site.url}/missing` })),
    /transaction/
  )
})

test('on the command line, a failed fetch prints how the address answered, without a stack trace', async () => {
  const sweep = await sweepOn('economy')
  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place: 'Fairs' }] })
  const cli = new URL('./cli.mjs', import.meta.url).pathname
  // Not spawnSync: the site answers from this process.
  const failed = await promisify(execFile)('node', [cli, 'documents', 'fetch', '--sweep', sweep.id, '--place', 'Fairs', '--url', `${site.url}/missing`]).then(
    () => assert.fail('the command should fail'),
    (error) => error
  )
  assert.equal(failed.code, 1)
  assert.equal(failed.stdout, '')
  assert.match(failed.stderr, /^Target: LOCAL.*\n.*\/missing answered 404 Not Found\n$/)
})

test('a page or file the user supplies is stored like a fetched one, marked as such', async () => {
  const sweep = await startSweep(db, { entity: 'regione-lombardia', category: 'social-protection', by: BY })
  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place: 'Hospitals' }, { place: 'Budget' }] })
  const url = `${site.url}/blocked`

  const page = await supplyDocument(db, { sweepId: sweep.id, place: 'Hospitals', url, file: 'saved.html', bytes: Buffer.from(PAGE), obtained: 'browser' })
  assert.equal(page.change, 'new')
  assert.equal(page.obtained, 'browser')
  assert.equal((await documentText(db, page.id)).text, PAGE_TEXT)

  const file = await supplyDocument(db, { sweepId: sweep.id, place: 'Budget', url: `${site.url}/blocked.pdf`, file: 'bilancio.pdf', bytes: site.pdf })
  assert.equal(file.obtained, 'supplied')
  assert.equal(file.type, 'pdf')

  // The same text fetched later is the same Document.
  site.serve('/blocked', PAGE)
  const fetched = await collectDocument(db, { sweepId: sweep.id, place: 'Hospitals', url })
  assert.equal(fetched.change, 'unchanged')
  assert.equal(fetched.id, page.id)
})

test('each Document has a Publisher, the Entity\'s own or outside', async () => {
  const sweep = await startSweep(db, { entity: 'regione-lombardia', category: 'culture-sport-and-leisure', by: BY })
  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place: 'Press' }, { place: 'Regional site' }] })

  // An address on no known site: a Publisher is made for its host, outside every Entity.
  const outside = await collectDocument(db, { sweepId: sweep.id, place: 'Press', url: `${site.url}/area-c` })
  assert.equal(outside.publisher.name, '127.0.0.1')
  assert.equal(outside.own, false)

  // A known site of the Entity, here under a subdomain.
  const own = await supplyDocument(db, {
    sweepId: sweep.id,
    place: 'Regional site',
    url: 'https://www.sanita.regione.lombardia.it/ospedali',
    file: 'ospedali.txt',
    bytes: Buffer.from(`Ospedali ${BY}`),
  })
  assert.equal(own.publisher.name, 'Regione Lombardia')
  assert.equal(own.own, true)
  await db.query(`DELETE FROM sou_documents WHERE id = $1`, [own.id])
})

test('offline, stored Documents are served and nothing is fetched', async () => {
  const sweep = await sweepOn('energy-and-utilities')
  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place: 'Offline' }] })
  const url = `${site.url}/offline-page`
  site.serve('/offline-page', '<p>Prima</p>')
  const online = await collectDocument(db, { sweepId: sweep.id, place: 'Offline', url })

  site.serve('/offline-page', '<p>Dopo</p>')
  const offline = await collectDocument(db, { sweepId: sweep.id, place: 'Offline', url, offline: true })
  assert.equal(offline.id, online.id)
  assert.equal(offline.change, 'unchanged')

  await assert.rejects(collectDocument(db, { sweepId: sweep.id, place: 'Offline', url: `${site.url}/never-stored`, offline: true }), /offline/i)
  await assert.rejects(
    supplyDocument(db, { sweepId: sweep.id, place: 'Offline', url, file: 'x.txt', bytes: Buffer.from('x'), offline: true }),
    /offline/i
  )
})

test('the report shows each entry with its outcome and its Documents as new, changed or unchanged', async () => {
  const sweep = await startSweep(db, { entity: 'regione-lombardia', category: 'housing-and-urban-development', by: BY })
  const url = `${site.url}/report-page`
  site.serve('/report-page', '<p>Uno</p>')
  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place: 'Schools' }, { place: 'Universities' }] })
  await collectDocument(db, { sweepId: sweep.id, place: 'Schools', url })
  await collectDocument(db, { sweepId: sweep.id, place: 'Schools', url })
  site.serve('/report-page', '<p>Due</p>')
  await collectDocument(db, { sweepId: sweep.id, place: 'Schools', url })
  await closeChecklistEntry(db, { sweepId: sweep.id, place: 'Schools', outcome: 'read' })
  await closeChecklistEntry(db, { sweepId: sweep.id, place: 'Universities', outcome: 'not-applicable', reason: 'Not regional.' })

  const report = await sweepReport(db, sweep.id)
  assert.deepEqual(
    report.checklist.map((e) => [e.place, e.outcome, e.reason, e.documents.map((d) => [d.change, d.obtained, d.own])]),
    [
      ['Schools', 'read', null, [['new', 'fetched', false], ['changed', 'fetched', false]]],
      ['Universities', 'not-applicable', 'Not regional.', []],
    ]
  )
  assert.deepEqual(report.documents, { new: 1, changed: 1, unchanged: 0 })
  assert.deepEqual(
    report.log.map((l) => l.action),
    ['sweep.started', 'checklist.added', 'checklist.added', 'document.new', 'document.unchanged', 'document.changed', 'checklist.read', 'checklist.not-applicable']
  )
})
