/**
 * The check day: the day Pint last looked at a record, set when a Pass is
 * approved, and the listing that says which records to look at next. Runs
 * against the local database, seeded (`pnpm db:reset`), on Entities and
 * Documents made for the run and removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startPass, passGaps, recordGap, approvePass, recordsByCheckDay } from './store.mjs'
import { setUp, entity, provision, initiative, document, cleanUp } from './test-fixtures.mjs'

let ctx
before(async () => {
  ctx = await setUp()
})
after(() => cleanUp(ctx))

const ROOT = 'transport-and-infrastructure'

const checkDay = async (table, { id }) => (await ctx.db.query(`SELECT checked_on::text AS day FROM ${table} WHERE id = $1`, [id])).rows[0].day
const today = async () => (await ctx.db.query(`SELECT current_date::text AS day`)).rows[0].day

test('approving a Pass sets the check day on a record with every Gap settled, not on one with a Gap waiting, with no Edit', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const icon = { mark: { glyph: 'Bike' } }
  const settled = await provision(db, e, { title: 'Bikemi', category: 'cycling', icon, status: 'active' })
  const asking = await provision(db, e, { title: 'Area C', category: 'traffic-control-and-information', icon, status: 'active' })
  const missing = await initiative(db, e, { title: 'Nuovo Ponte', category: 'surface-networks', status: 'planned' })
  const dropped = await initiative(db, e, { title: 'Nuova Piazza', category: 'surface-networks', status: 'planned' })
  const elsewhere = await provision(db, e, { title: 'Raccolta differenziata', category: 'waste', icon, status: 'active' })
  const { id: doc } = await document(db, tag, { text: 'Niente.' })

  const pass = await startPass(db, { entity: e.slug, category: ROOT, by })
  for (const g of await passGaps(db, pass.id, { outcome: 'open' })) {
    const waits = { [asking.id]: 'answer', [missing.id]: 'document' }[g.record_id]
    await recordGap(db, {
      gapId: g.id,
      by,
      ...(waits && g.field === 'status' ? { outcome: 'waiting', waiting_for: waits, waiting_on: 'Is it open?' } : { outcome: 'not-found', consulted_ids: [doc] }),
    })
  }
  assert.equal(await checkDay('gov_provisions', settled), null)
  await approvePass(db, { passId: pass.id, by })

  assert.equal(await checkDay('gov_provisions', settled), await today())
  assert.equal(await checkDay('gov_initiatives', dropped), await today())
  assert.equal(await checkDay('gov_provisions', asking), null)
  assert.equal(await checkDay('gov_initiatives', missing), null)
  assert.equal(await checkDay('gov_provisions', elsewhere), null)
  const { rows } = await db.query(`SELECT id FROM research_edits WHERE pass_id = $1`, [pass.id])
  assert.deepEqual(rows, [])
})

test("an Entity's records are listed by oldest check day, never checked first, those over and checked last", async () => {
  const { db, tag } = ctx
  const e = await entity(db, tag)
  await provision(db, e, { title: 'Bikemi', category: 'cycling', status: 'active', ends_on: null, checked_on: '2026-05-01' })
  await provision(db, e, { title: 'Vecchia tariffa', category: 'public-transport', checked_on: '2024-01-01' })
  await initiative(db, e, { title: 'Nuovo Ponte', category: 'surface-networks', status: 'in_progress', checked_on: '2025-05-01' })
  await initiative(db, e, { title: 'Nuovo Forno', category: 'waste', status: 'delivered' })
  assert.deepEqual(
    (await recordsByCheckDay(db, { entity: e.slug })).map((r) => [r.title, r.kind, r.category.key, r.checked_on, r.over]),
    [
      ['Nuovo Forno', 'initiative', 'environment', null, true],
      ['Nuovo Ponte', 'initiative', ROOT, '2025-05-01', false],
      ['Bikemi', 'provision', ROOT, '2026-05-01', false],
      ['Vecchia tariffa', 'provision', ROOT, '2024-01-01', true],
    ]
  )
})
