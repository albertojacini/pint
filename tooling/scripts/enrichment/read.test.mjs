/**
 * The read fields: status, dates and description, each a fact a Document
 * states. Runs against the local database, seeded (`pnpm db:reset`), on
 * Entities and Documents made for the run and removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { isoDay } from '../db/sql.mjs'
import { proposeEdits, decideEdits, applyEdits } from '../research/edits.mjs'
import { startPass, passGaps, recordGap, recordBrief, collectDocument, supplyDocument, passReport, approvePass } from './store.mjs'
import { startSite } from '../documents/test-site.mjs'
import { approvalTable } from './approval.mjs'
import { setUp, entity, provision, initiative, document, linkSource, closedFields, cleanUp } from './test-fixtures.mjs'

let ctx
before(async () => {
  ctx = await setUp()
})
after(() => cleanUp(ctx))

const ROOT = 'transport-and-infrastructure'

test('an update sets each date on its own kind of record only, and a description on both', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const p = await provision(db, e, { title: 'Area B', category: 'traffic-control-and-information' })
  const i = await initiative(db, e, { title: 'Prolungamento M5', category: 'surface-networks' })
  const { id: doc } = await document(db, tag, { text: 'Area B è attiva dal 25 febbraio 2019.' })
  const update = (target, payload) => proposeEdits(db, { by, edits: [{ operation: 'update', target_id: target.id, confidence: 0.8, payload, document_ids: [doc] }] })

  await assert.rejects(update(p, { started_on: '2019-02-25' }), /not started_on/)
  await assert.rejects(update(p, { target_on: '2030-01-01' }), /not target_on/)
  await assert.rejects(update(i, { starts_on: '2019-02-25' }), /not starts_on/)
  await assert.rejects(update(i, { ends_on: '2030-01-01' }), /not ends_on/)
  await assert.rejects(update(p, { starts_on: '25 febbraio 2019' }), /YYYY-MM-DD/)

  const [dates] = await update(p, { starts_on: '2019-02-25', ends_on: '2030-12-31' })
  assert.deepEqual(dates.payload, { starts_on: '2019-02-25', ends_on: '2030-12-31' })
  const [described] = await update(i, {
    description: 'Il prolungamento della linea M5 porta la metropolitana a Monza. I lavori sono finanziati da Stato, Regione e Comuni.',
    started_on: '2024-03-01',
    target_on: '2031-12-31',
  })
  assert.equal(described.target_table, 'gov_initiatives')
  await assert.rejects(
    proposeEdits(db, { by, edits: [{ operation: 'update', target_id: p.id, confidence: 0.8, payload: { description: 'Area B è la zona a traffico limitato. Copre quasi tutta la città.' } }] }),
    /document_ids/
  )
  await assert.rejects(update(p, { description: 'Area B. '.repeat(100) }), /Description of \d+ characters/)
})

// The read Gaps of a Pass, as "record: field" or "record: field (outcome)",
// sorted; not the fields only an Initiative has (initiative.test.mjs).
const readGaps = async (db, passId) =>
  closedFields(await passGaps(db, passId))
    .filter((g) => !['icon', 'first_named_on', 'planned_cost', 'actual_cost', 'targets'].includes(g.field))
    .map((g) => `${g.record.title}: ${g.field}${g.outcome ? ` (${g.outcome})` : ''}`)
    .sort()

test('a Pass makes a Gap for each read field that is empty, or filled and out of date', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const icon = { mark: { glyph: 'Bike' } }
  const full = { tagline: 'Una riga.', description: 'Già descritto.', icon, described: false }
  // Empty: every read field.
  await provision(db, e, { title: 'A nuova', category: 'cycling', described: false })
  // Ended, in the past: nothing goes out of date.
  await provision(db, e, { title: 'B finita', category: 'cycling', status: 'ended', starts_on: '2010-01-01', ends_on: '2020-01-01', ...full })
  // Active with a planned end: status and end are checked again.
  await provision(db, e, { title: 'C in corso', category: 'cycling', status: 'active', starts_on: '2010-01-01', ends_on: '2099-01-01', ...full })
  // An Initiative under way: its end date does not apply yet; its target is checked again.
  await initiative(db, e, { title: 'D cantiere', category: 'surface-networks', status: 'in_progress', started_on: '2024-01-01', target_on: '2030-01-01', description: 'x' })
  // Delivered: nothing goes out of date.
  await initiative(db, e, { title: 'E consegnata', category: 'surface-networks', status: 'delivered', started_on: '2020-01-01', target_on: '2022-01-01', ended_on: '2022-06-01', description: 'x' })
  // No status: the end date may still apply.
  await initiative(db, e, { title: 'F ignota', category: 'surface-networks' })

  const pass = await startPass(db, { entity: e.slug, category: ROOT, by })
  assert.deepEqual(await readGaps(db, pass.id), [
    'A nuova: description',
    'A nuova: ends_on',
    'A nuova: starts_on',
    'A nuova: status',
    'A nuova: tagline',
    'C in corso: ends_on',
    'C in corso: status',
    'D cantiere: ended_on (not-applicable)',
    'D cantiere: status',
    'D cantiere: target_on',
    'F ignota: description',
    'F ignota: ended_on',
    'F ignota: started_on',
    'F ignota: status',
    'F ignota: target_on',
  ])
})

// A Pass over one new Entity's records. @returns { e, pass, gap: (title, field) => gap }
async function passOver(make) {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  await make(e)
  const pass = await startPass(db, { entity: e.slug, category: ROOT, by })
  const gaps = await passGaps(db, pass.id)
  return { e, pass, gap: (title, field) => gaps.find((g) => g.record.title === title && g.field === field) }
}

test('a read value is proposed with its quote, which must be in its Document; a status proposes a status Edit', async () => {
  const { db, tag, by } = ctx
  const { gap } = await passOver((e) => provision(db, e, { title: 'Area C', category: 'traffic-control-and-information', described: false }))
  const { id: doc } = await document(db, tag, { text: 'Area C\nLa ztl Area C è attiva dal 16 gennaio 2012,\nnei giorni feriali.' })

  const starts = gap('Area C', 'starts_on')
  await assert.rejects(
    recordGap(db, { gapId: starts.id, by, outcome: 'proposed', value: '2012-01-16', confidence: 0.9, document_id: doc, quote: 'attiva dal 15 gennaio 2012' }),
    /quote is not in Document/
  )
  await assert.rejects(recordGap(db, { gapId: starts.id, by, outcome: 'proposed', value: '2012-01-16', confidence: 0.9, document_id: doc }), /quote/)
  await assert.rejects(recordGap(db, { gapId: starts.id, by, outcome: 'proposed', value: '2012-01-16', confidence: 0.9, quote: 'attiva dal 16 gennaio 2012' }), /document_id/)

  // Line breaks and curly quotes in the page are not the reader's to reproduce.
  const { gap: proposed, edits: [edit] } = await recordGap(db, {
    gapId: starts.id, by, outcome: 'proposed', value: '2012-01-16', confidence: 0.9, document_id: doc, quote: 'attiva dal 16 gennaio 2012, nei giorni feriali',
  })
  assert.equal(proposed.quote, 'attiva dal 16 gennaio 2012, nei giorni feriali')
  assert.equal(proposed.document_id, doc)
  assert.deepEqual([edit.operation, edit.payload, edit.document_ids], ['update', { starts_on: '2012-01-16' }, [doc]])

  const { edits: [status] } = await recordGap(db, {
    gapId: gap('Area C', 'status').id, by, outcome: 'proposed', value: 'active', confidence: 0.8, document_id: doc, quote: 'La ztl Area C è attiva',
  })
  assert.deepEqual([status.operation, status.payload], ['status', { status: 'active' }])
})

test('a description cites its Documents, with no quote; a value the record already has is confirmed, with no Edit', async () => {
  const { db, tag, by } = ctx
  const { gap } = await passOver((e) =>
    initiative(db, e, { title: 'Metrotranvia Seregno', category: 'surface-networks', status: 'in_progress', started_on: '2022-05-01', target_on: '2027-12-31' })
  )
  const { id: doc } = await document(db, tag, { text: 'La metrotranvia Milano-Seregno sarà completata entro il 31 dicembre 2027.' })
  const description = 'La metrotranvia collega Milano a Seregno. I lavori sono in corso.'
  await assert.rejects(recordGap(db, { gapId: gap('Metrotranvia Seregno', 'description').id, by, outcome: 'proposed', value: description, confidence: 0.7 }), /cited_ids/)
  const { gap: described, edits: [edit] } = await recordGap(db, {
    gapId: gap('Metrotranvia Seregno', 'description').id, by, outcome: 'proposed', value: description, confidence: 0.7, cited_ids: [doc],
  })
  assert.deepEqual(described.cited_ids, [doc])
  assert.deepEqual(edit.document_ids, [doc])

  const { gap: confirmed, edits: none } = await recordGap(db, {
    gapId: gap('Metrotranvia Seregno', 'target_on').id, by, outcome: 'proposed', value: '2027-12-31', confidence: 0.9, document_id: doc, quote: 'completata entro il 31 dicembre 2027',
  })
  assert.equal(confirmed.outcome, 'confirmed')
  assert.deepEqual(none, [])
  assert.equal(confirmed.edit, null)
})

test('Documents that disagree: a higher tier wins; within a tier the latest, the older value noted; two official ones of about the same date wait for an answer', async () => {
  const { db, tag, by } = ctx
  let e
  const { gap } = await passOver(async (made) => {
    e = made
    for (const title of ['M4', 'M6', 'Circle line']) {
      await initiative(db, made, { title, category: 'surface-networks', status: 'in_progress', started_on: '2015-01-01', description: 'x' })
    }
  })
  const own = (text) => document(db, tag, { site: 'comune', text, own: e })
  const news = (text) => document(db, tag, { site: 'giornale', text, tier: 'unverified' })
  const reading = (doc, value, quote, dated) => ({ value, quote, document_id: doc.id, ...(dated && { dated }) })

  // The Entity's own site over a newspaper, however recent the newspaper.
  const official = await own('La M4 sarà completata nel 2026, il 30 giugno 2026.')
  const paper = await news('Slitta ancora la M4: fine lavori il 31 dicembre 2027.')
  const { gap: m4, edits: [edit] } = await recordGap(db, {
    gapId: gap('M4', 'target_on').id, by, outcome: 'proposed', confidence: 0.8,
    readings: [reading(paper, '2027-12-31', 'fine lavori il 31 dicembre 2027', '2025-06-01'), reading(official, '2026-06-30', 'il 30 giugno 2026', '2024-01-10')],
  })
  assert.deepEqual([m4.outcome, m4.value, m4.document_id], ['proposed', '2026-06-30', official.id])
  assert.deepEqual(edit.payload, { target_on: '2026-06-30' })
  // The day its Document bears goes with the Edit: it dates the Change a replaced value leaves.
  assert.equal(isoDay(edit.dated), '2024-01-10')
  assert.deepEqual(m4.superseded.map((r) => [r.value, r.tier]), [['2027-12-31', 'unverified']])

  // Within a tier, the most recent Document that states something new; the older value is noted.
  const older = await own('Il cantiere della M6 si chiuderà il 31 marzo 2032.')
  const newer = await own('Nuovo cronoprogramma: la M6 si chiuderà il 30 settembre 2033.')
  const { gap: m6 } = await recordGap(db, {
    gapId: gap('M6', 'target_on').id, by, outcome: 'proposed', confidence: 0.8,
    readings: [reading(older, '2032-03-31', 'si chiuderà il 31 marzo 2032', '2023-02-01'), reading(newer, '2033-09-30', 'si chiuderà il 30 settembre 2033', '2025-02-01')],
  })
  assert.deepEqual([m6.value, m6.document_id], ['2033-09-30', newer.id])
  assert.deepEqual(m6.superseded.map((r) => [r.value, r.document_id, r.dated]), [['2032-03-31', older.id, '2023-02-01']])

  // Two official Documents of about the same date that contradict each other: the user decides.
  const one = await own('La Circle line aprirà il 1 marzo 2030.')
  const two = await own('La Circle line aprirà il 1 settembre 2031.')
  const { gap: circle, edits: none } = await recordGap(db, {
    gapId: gap('Circle line', 'target_on').id, by, outcome: 'proposed', confidence: 0.8,
    readings: [reading(one, '2030-03-01', 'aprirà il 1 marzo 2030', '2025-04-01'), reading(two, '2031-09-01', 'aprirà il 1 settembre 2031', '2025-04-20')],
  })
  assert.deepEqual(none, [])
  assert.deepEqual([circle.outcome, circle.waiting_for], ['waiting', 'answer'])
  assert.match(circle.waiting_on, /2030-03-01.*2031-09-01|2031-09-01.*2030-03-01/)
  assert.equal(circle.superseded.length, 2)

  // Every reading's quote is checked.
  await assert.rejects(
    recordGap(db, { gapId: gap('Circle line', 'started_on')?.id ?? gap('Circle line', 'status').id, by, outcome: 'proposed', confidence: 0.5, readings: [reading(one, 'in_progress', 'lavori in corso')] }),
    /quote is not in Document/
  )
})

test("a record's brief says where to look: its Documents, then its Entity's own sites; Documents collected for its Gaps are linked to them", async () => {
  const { db, tag, by } = ctx
  const site = await startSite()
  try {
    let e, p
    const { pass, gap } = await passOver(async (made) => {
      e = made
      p = await provision(db, made, { title: 'Area B', category: 'traffic-control-and-information', described: false })
    })
    const source = await document(db, tag, { site: 'municipio', text: 'Area B è la ztl più grande d\'Italia.', own: e })
    await linkSource(db, p, source.id)

    const brief = await recordBrief(db, { passId: pass.id, recordId: p.id })
    assert.equal(brief.record.title, 'Area B')
    assert.deepEqual(closedFields(brief.gaps).map((g) => g.field).sort(), ['description', 'ends_on', 'icon', 'starts_on', 'status', 'tagline'])
    assert.deepEqual(brief.documents.map((d) => [d.id, d.tier, d.own]), [[source.id, 'official', true]])
    assert.deepEqual(brief.own_sites, [`municipio.${tag}.example.test`])
    assert.deepEqual(brief.collected, [])

    const ids = [gap('Area B', 'starts_on').id, gap('Area B', 'ends_on').id]
    const fetched = await collectDocument(db, { gapIds: ids, url: `${site.url}/area-c` })
    assert.equal(fetched.change, 'new')
    const again = await collectDocument(db, { gapIds: [gap('Area B', 'status').id], url: `${site.url}/area-c` })
    assert.deepEqual([again.id, again.change], [fetched.id, 'unchanged'])
    await assert.rejects(collectDocument(db, { gapIds: ids, url: `${site.url}/missing` }), /404/)
    const supplied = await supplyDocument(db, { gapIds: ids, url: `${site.url}/blocked`, file: 'page.txt', bytes: Buffer.from(`Area B ${tag}`) })
    assert.equal(supplied.obtained, 'supplied')

    const collected = (await recordBrief(db, { passId: pass.id, recordId: p.id })).collected
    assert.deepEqual(
      collected.map((d) => [d.id, d.gap_fields.sort()]),
      [[fetched.id, ['ends_on', 'starts_on', 'status']], [supplied.id, ['ends_on', 'starts_on']]]
    )
    const log = (await passReport(db, pass.id)).log.map((l) => l.action)
    assert.deepEqual(log.filter((a) => a.startsWith('document.')), ['document.new', 'document.unchanged', 'document.failed', 'document.new'])
  } finally {
    site.close()
    await db.query(`DELETE FROM sou_documents WHERE url LIKE $1`, [`${site.url}/%`])
  }
})

test('a repeated Pass with nothing changed proposes nothing: it rechecks only what goes out of date; a new Document reopens a not found', async () => {
  const { db, tag, by } = ctx
  let p
  const { e, pass, gap } = await passOver(async (made) => {
    p = await provision(db, made, { title: 'Bikemi', category: 'cycling', tagline: 'Una riga.', described: false, icon: { mark: { glyph: 'Bike' } } })
  })
  const { id: doc } = await document(db, tag, { text: 'BikeMi è il servizio di bike sharing di Milano, attivo dal 2 dicembre 2008.' })
  const read = (field, value, quote) => recordGap(db, { gapId: gap('Bikemi', field).id, by, outcome: 'proposed', confidence: 0.9, value, document_id: doc, quote })
  await read('status', 'active', 'attivo dal 2 dicembre 2008')
  await read('starts_on', '2008-12-02', 'attivo dal 2 dicembre 2008')
  await recordGap(db, { gapId: gap('Bikemi', 'description').id, by, outcome: 'proposed', confidence: 0.8, value: 'BikeMi è il bike sharing di Milano. È attivo dal 2008.', cited_ids: [doc] })
  await recordGap(db, { gapId: gap('Bikemi', 'ends_on').id, by, outcome: 'not-found', consulted_ids: [doc] })
  await decideEdits(db, { passId: pass.id, decision: 'approved', by })
  await applyEdits(db, { passId: pass.id })
  await approvePass(db, { passId: pass.id, by })
  const { rows: sources } = await db.query(`SELECT document_id FROM gov_record_documents WHERE provision_id = $1`, [p.id])
  assert.deepEqual(sources.map((s) => s.document_id), [doc])

  // Only the status goes out of date; read again, it is what the record says.
  const again = await startPass(db, { entity: e.slug, category: ROOT, by })
  const [status, ...none] = await passGaps(db, again.id)
  assert.deepEqual([status.field, none], ['status', []])
  const { gap: confirmed } = await recordGap(db, { gapId: status.id, by, outcome: 'proposed', confidence: 0.9, value: 'active', document_id: doc, quote: 'attivo dal 2 dicembre 2008' })
  assert.equal(confirmed.outcome, 'confirmed')
  await approvePass(db, { passId: again.id, by })
  assert.deepEqual((await passReport(db, again.id)).edits, [])

  // A Document added to the record since: the end date is looked for again.
  const { id: newer } = await document(db, tag, { text: 'BikeMi: il contratto scade il 31 dicembre 2030.' })
  await linkSource(db, p, newer)
  const third = await startPass(db, { entity: e.slug, category: ROOT, by })
  assert.deepEqual((await passGaps(db, third.id)).map((g) => g.field).sort(), ['ends_on', 'status'])
})

test('approval shows each read value next to its quote and Document, and what it replaces', async () => {
  const { db, tag, by } = ctx
  let e
  const { pass, gap } = await passOver(async (made) => {
    e = made
    await initiative(db, made, { title: 'Nuovo Ponte', category: 'surface-networks', status: 'in_progress', started_on: '2020-01-01', description: 'x' })
  })
  const official = await document(db, tag, { site: 'palazzo', text: 'Il Nuovo Ponte sarà aperto entro il 30 aprile 2029.', own: e })
  const paper = await document(db, tag, { site: 'cronaca', text: 'Il Nuovo Ponte aprirà a fine 2028.' })
  await recordGap(db, {
    gapId: gap('Nuovo Ponte', 'target_on').id, by, outcome: 'proposed', confidence: 0.7,
    readings: [
      { value: '2029-04-30', quote: 'aperto entro il 30 aprile 2029', document_id: official.id },
      { value: '2028-12-31', quote: 'aprirà a fine 2028', document_id: paper.id },
    ],
  })
  const [row] = (await approvalTable(db, pass.id)).edits
  assert.deepEqual(row.payload, { target_on: '2029-04-30' })
  assert.equal(row.gap.quote, 'aperto entro il 30 aprile 2029')
  assert.deepEqual([row.gap.document.url, row.gap.document.tier], [official.url, 'official'])
  assert.deepEqual(row.gap.superseded.map((r) => r.value), ['2028-12-31'])
})

test('a recorded value cannot pass itself off as an answer: its quote is checked all the same', async () => {
  const { db, tag, by } = ctx
  const { gap } = await passOver((e) => provision(db, e, { title: 'Area D', category: 'traffic-control-and-information', described: false }))
  const { id: doc } = await document(db, tag, { text: 'Area D è attiva dal 1 marzo 2020.' })
  await assert.rejects(
    recordGap(db, { gapId: gap('Area D', 'starts_on').id, by, outcome: 'proposed', value: '2020-03-02', confidence: 0.9, document_id: doc, quote: 'attiva dal 2 marzo 2020', answered: true }),
    /quote is not in Document/
  )
})

test("a confirmed value makes its Document a source of the record, as an applied Edit's would", async () => {
  const { db, tag, by } = ctx
  let i
  const { gap } = await passOver(async (e) => {
    i = await initiative(db, e, { title: 'Ponte Lambro', category: 'surface-networks', status: 'in_progress', started_on: '2022-05-01', target_on: '2027-12-31' })
  })
  const { id: doc } = await document(db, tag, { text: 'Il Ponte Lambro sarà completato entro il 31 dicembre 2027.' })
  const { gap: confirmed } = await recordGap(db, {
    gapId: gap('Ponte Lambro', 'target_on').id, by, outcome: 'proposed', value: '2027-12-31', confidence: 0.9, document_id: doc, quote: 'completato entro il 31 dicembre 2027',
  })
  assert.equal(confirmed.outcome, 'confirmed')
  const { rows } = await db.query(`SELECT document_id FROM gov_record_documents WHERE initiative_id = $1`, [i.id])
  assert.deepEqual(rows.map((r) => r.document_id), [doc])
})

test('a not found is looked for again when a Document consulted for it has changed; an empty status, on every Pass while the record is not over', async () => {
  const { db, tag, by } = ctx
  const { e, pass, gap } = await passOver((made) => provision(db, made, { title: 'Navigli', category: 'cycling', tagline: 'Una riga.', described: false, icon: { mark: { glyph: 'Bike' } } }))
  const { id: doc } = await document(db, tag, { path: 'navigli', text: 'I Navigli sono i canali di Milano.' })
  for (const field of ['status', 'starts_on', 'ends_on', 'description']) {
    await recordGap(db, { gapId: gap('Navigli', field).id, by, outcome: 'not-found', consulted_ids: [doc] })
  }
  await approvePass(db, { passId: pass.id, by })

  // Nothing new: only the empty status is looked for again.
  const again = await startPass(db, { entity: e.slug, category: ROOT, by })
  const [status, ...none] = await passGaps(db, again.id)
  assert.deepEqual([status.field, none], ['status', []])
  // The brief says where it was looked for before, and that nothing there has changed.
  const brief = await recordBrief(db, { passId: again.id, recordId: status.record_id })
  assert.deepEqual(brief.consulted_before.map((d) => [d.id, d.fields, d.newer]), [[doc, ['status'], null]])
  await recordGap(db, { gapId: status.id, by, outcome: 'not-found', consulted_ids: [doc] })
  await approvePass(db, { passId: again.id, by })

  // The page consulted says something else now: everything it was consulted for is looked for again.
  const { id: changed } = await document(db, tag, { path: 'navigli', text: 'I Navigli: la nuova ciclabile è aperta dal 1 aprile 2024.' })
  const third = await startPass(db, { entity: e.slug, category: ROOT, by })
  assert.deepEqual((await passGaps(db, third.id)).map((g) => g.field).sort(), ['description', 'ends_on', 'starts_on', 'status'])
  const { consulted_before } = await recordBrief(db, { passId: third.id, recordId: status.record_id })
  assert.deepEqual(consulted_before.map((d) => [d.id, d.fields, d.newer]), [[doc, ['description', 'ends_on', 'starts_on', 'status'], changed]])
})
