/**
 * Passes and their Gaps: one open Pass per Entity and root, the block between
 * a Pass and a Sweep, Gaps made from the field list, a repeated Pass. Runs
 * against the local database, seeded (`pnpm db:reset`), on Entities made for
 * the run and removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startSweep, approveSweep } from '../inventory/store.mjs'
import { startPass, approvePass, passGaps } from './store.mjs'
import { setUp, entity, provision, closedFields, cleanUp } from './test-fixtures.mjs'

let ctx
before(async () => {
  ctx = await setUp()
})
after(() => cleanUp(ctx))

test('a Pass starts on an Entity and a root Category, and asking again resumes it', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const pass = await startPass(db, { entity: e.slug, category: 'transport-and-infrastructure', by })
  assert.equal(pass.entity.slug, e.slug)
  assert.equal(pass.category.key, 'transport-and-infrastructure')
  assert.equal(pass.open, true)

  const again = await startPass(db, { entity: e.slug, category: 'transport-and-infrastructure', by: `${by}-again` })
  assert.equal(again.id, pass.id)
})

test('a Category below the root is refused', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  await assert.rejects(startPass(db, { entity: e.slug, category: 'metro', by }), /root Category/)
})

test('a Pass makes one Gap per empty field of each record under its root, and none for a filled one', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const bikes = await provision(db, e, { title: 'Rete ciclabile', category: 'cycling' })
  const metro = await provision(db, e, { title: 'Metropolitana', category: 'metro' })
  await provision(db, e, { title: 'Car sharing', category: 'shared-and-electric-mobility', icon: { mark: { glyph: 'Car' } } })
  await provision(db, e, { title: 'Raccolta differenziata', category: 'waste' })

  const pass = await startPass(db, { entity: e.slug, category: 'transport-and-infrastructure', by })
  const gaps = closedFields(await passGaps(db, pass.id))
  assert.deepEqual(
    gaps.map((g) => [g.record.title, g.field, g.outcome]).sort(),
    [
      ['Metropolitana', 'icon', null],
      ['Rete ciclabile', 'icon', null],
    ]
  )
  assert.deepEqual(gaps.map((g) => g.record_id).sort(), [bikes.id, metro.id].sort())
  assert.equal((await passGaps(db, pass.id, { outcome: 'open' })).length, 2)

  // Resuming makes none again.
  await startPass(db, { entity: e.slug, category: 'transport-and-infrastructure', by })
  assert.equal(closedFields(await passGaps(db, pass.id)).length, 2)
})

test('a Pass is refused while a Sweep of the same Entity and root is open, and the other way round', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const sweep = await startSweep(db, { entity: e.slug, category: 'education', by })
  await assert.rejects(startPass(db, { entity: e.slug, category: 'education', by }), /Sweep .* is open/)
  // Another root is free.
  await startPass(db, { entity: e.slug, category: 'health', by })
  await approveSweep(db, { sweepId: sweep.id, by })
  await startPass(db, { entity: e.slug, category: 'education', by })

  await assert.rejects(startSweep(db, { entity: e.slug, category: 'health', by }), /Pass .* is open/)
})

test('approving a Pass sets the day its Entity and root were last described, next to the day last swept, with no Edit', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const covered = async () =>
    (
      await db.query(
        `SELECT k.key, c.swept_on::text, c.described_on = current_date AS described_today
         FROM gov_coverage c JOIN tax_categories k ON k.id = c.category_id WHERE c.entity_id = $1`,
        [e.id]
      )
    ).rows
  const sweep = await startSweep(db, { entity: e.slug, category: 'education', by })
  await approveSweep(db, { sweepId: sweep.id, by })
  await db.query(`UPDATE gov_coverage SET swept_on = '2020-01-01' WHERE entity_id = $1`, [e.id])
  const pass = await startPass(db, { entity: e.slug, category: 'education', by })
  assert.deepEqual(await covered(), [{ key: 'education', swept_on: '2020-01-01', described_today: null }])
  await approvePass(db, { passId: pass.id, by })
  assert.deepEqual(await covered(), [{ key: 'education', swept_on: '2020-01-01', described_today: true }])
  const { rows } = await db.query(`SELECT id FROM research_edits WHERE pass_id = $1`, [pass.id])
  assert.deepEqual(rows, [])
})
