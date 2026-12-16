/**
 * What the evaluation reads of Enrichment's Gaps. Runs against the local
 * database, seeded (`pnpm db:reset`), on an Entity made for the run and
 * removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startPass, passGaps, recordGap } from '../store.mjs'
import { setUp, entity, initiative, cleanUp } from '../test-fixtures.mjs'
import { loadReadings } from './command.mjs'
import { NOT_STATED } from './score.mjs'

let ctx
before(async () => {
  ctx = await setUp()
})
after(() => cleanUp(ctx))

const ROOT = 'transport-and-infrastructure'

test('a Gap not applicable reads as "not stated"; one waiting, or open, as no value', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  await initiative(db, e, { title: 'Cantiere', category: 'surface-networks', status: 'in_progress', started_on: '2024-01-01', target_on: '2030-01-01', description: 'x' })
  const pass = await startPass(db, { entity: e.slug, category: ROOT, by })
  const gap = (field) => passGaps(db, pass.id).then((gaps) => gaps.find((g) => g.field === field))
  await recordGap(db, { gapId: (await gap('target_on')).id, by, outcome: 'waiting', waiting_for: 'answer', waiting_on: 'Quando?' })

  const [read] = await loadReadings(db, e.slug, ROOT)
  assert.equal(read.fields.ended_on, NOT_STATED)
  assert.equal(read.fields.target_on, null)
  assert.equal(read.fields.status, null)
})
