/**
 * The tagline: a composed read field, filled only where a record has none.
 * Runs against the local database, seeded (`pnpm db:reset`), on Entities and
 * Documents made for the run and removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { decideEdits, applyEdits } from '../research/edits.mjs'
import { startPass, passGaps, recordGap, approvePass } from './store.mjs'
import { setUp, entity, provision, initiative, document, settleOthers, cleanUp } from './test-fixtures.mjs'

let ctx
before(async () => {
  ctx = await setUp()
})
after(() => cleanUp(ctx))

const ROOT = 'transport-and-infrastructure'
const DELIVERED = { status: 'delivered', first_named_on: '2018-01-01', started_on: '2020-01-01', target_on: '2022-01-01', ended_on: '2022-01-01', planned_cost: 1, actual_cost: 1, currency: 'EUR', description: 'x' }

const taglineGaps = async (pass) => (await passGaps(ctx.db, pass.id)).filter((g) => g.field === 'tagline')

test('a record with no tagline has a Gap, of either kind; one that has a tagline has none', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  await provision(db, e, { title: 'Bikemi', category: 'cycling', tagline: null })
  await provision(db, e, { title: 'Area C', category: 'traffic-control-and-information', tagline: 'La zona a pagamento del centro' })
  await initiative(db, e, { title: 'Nuovo Ponte', category: 'surface-networks', tagline: null })
  await initiative(db, e, { title: 'Nuova Piazza', category: 'surface-networks', tagline: 'Una piazza pedonale al posto del parcheggio' })
  const pass = await startPass(db, { entity: e.slug, category: ROOT, by })
  assert.deepEqual((await taglineGaps(pass)).map((g) => [g.record.title, g.outcome]).sort(), [['Bikemi', null], ['Nuovo Ponte', null]])
})

test('a tagline cites its Documents, is held to the length of a card, and once applied is never proposed again', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const i = await initiative(db, e, { title: 'Nuovo Ponte', category: 'surface-networks', ...DELIVERED, tagline: null })
  const { id: doc } = await document(db, tag, { text: 'Il nuovo ponte ciclabile unisce le due rive.' })
  const pass = await startPass(db, { entity: e.slug, category: ROOT, by })
  const [gap] = await taglineGaps(pass)
  const propose = (value, more = { cited_ids: [doc] }) => recordGap(db, { gapId: gap.id, by, outcome: 'proposed', confidence: 0.8, value, ...more })

  await assert.rejects(propose('Un ponte ciclabile fra le due rive', {}), /cited_ids/)
  await assert.rejects(propose('x'.repeat(101)), /Tagline of 101 characters, over 100/)
  assert.equal((await taglineGaps(pass))[0].outcome, null)

  const { edits: [edit] } = await propose('Un ponte ciclabile fra le due rive')
  assert.deepEqual([edit.operation, edit.payload, edit.pass_id, edit.gap_id], ['update', { tagline: 'Un ponte ciclabile fra le due rive' }, pass.id, gap.id])
  await decideEdits(db, { ids: [edit.id], decision: 'approved', by })
  await applyEdits(db, { ids: [edit.id] })
  const { rows: [row] } = await db.query(`SELECT tagline FROM gov_initiatives WHERE id = $1`, [i.id])
  assert.equal(row.tagline, 'Un ponte ciclabile fra le due rive')
  const { rows: sources } = await db.query(`SELECT document_id FROM gov_record_documents WHERE initiative_id = $1`, [i.id])
  assert.deepEqual(sources.map((s) => s.document_id), [doc])

  await settleOthers(ctx, pass, 'tagline')
  // The Initiative targets nothing: that Gap is settled too.
  for (const g of await passGaps(db, pass.id, { outcome: 'open' })) await recordGap(db, { gapId: g.id, by, outcome: 'not-found', consulted_ids: [doc] })
  await approvePass(db, { passId: pass.id, by })
  assert.deepEqual(await taglineGaps(await startPass(db, { entity: e.slug, category: ROOT, by })), [])
})
