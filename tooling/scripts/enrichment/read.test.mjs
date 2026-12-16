/**
 * The read fields: status, dates and description, each a fact a Document
 * states. Runs against the local database, seeded (`pnpm db:reset`), on
 * Entities and Documents made for the run and removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { proposeEdits } from '../research/edits.mjs'
import { startPass, passGaps } from './store.mjs'
import { setUp, entity, provision, initiative, document, cleanUp } from './test-fixtures.mjs'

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

// The read Gaps of a Pass, as "record: field" or "record: field (outcome)", sorted.
const readGaps = async (db, passId) =>
  (await passGaps(db, passId))
    .filter((g) => g.field !== 'icon')
    .map((g) => `${g.record.title}: ${g.field}${g.outcome ? ` (${g.outcome})` : ''}`)
    .sort()

test('a Pass makes a Gap for each read field that is empty, or filled and out of date', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const icon = { mark: { glyph: 'Bike' } }
  const full = { description: 'Già descritto.', icon, described: false }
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
