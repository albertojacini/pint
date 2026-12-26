/**
 * Relevance, a judged field on four levels: its Edits, which need no
 * Documents; the Gap of a record not judged yet; and what a new version of
 * the rubric reopens. Runs against the local database, seeded
 * (`pnpm db:reset`), on Entities made for the run and removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { proposeEdits, decideEdits, applyEdits } from '../research/edits.mjs'
import { startPass, passGaps, recordGap, approvePass } from './store.mjs'
import { setUp, entity, provision, initiative, cleanUp } from './test-fixtures.mjs'

let ctx
before(async () => {
  ctx = await setUp()
})
after(() => cleanUp(ctx))

const ROOT = 'transport-and-infrastructure'
const ICON = { mark: { glyph: 'Bike' } }

// A record that leaves a Pass nothing to do but its relevance.
const metro = (e, more = {}) => provision(ctx.db, e, { title: 'Metropolitana', category: 'metro', icon: ICON, relevance: null, ...more })
const DROPPED = { status: 'dropped', started_on: '2020-01-01', ended_on: '2021-01-01', target_on: '2022-01-01', description: 'x' }

const relevanceGaps = async (passId) => (await passGaps(ctx.db, passId)).filter((g) => g.field === 'relevance')
const start = (e) => startPass(ctx.db, { entity: e.slug, category: ROOT, by: ctx.by })
const relevanceOf = async (table, id) => (await ctx.db.query(`SELECT relevance FROM ${table} WHERE id = $1`, [id])).rows[0].relevance

// Settle every open Gap but relevance as not applicable, so the Pass can close.
async function closePass(passId) {
  const { db, by } = ctx
  for (const g of (await passGaps(db, passId, { outcome: 'open' })).filter((g) => g.field !== 'relevance')) {
    await recordGap(db, { gapId: g.id, by, outcome: 'not-applicable', reason: 'Non serve alla prova' })
  }
  await decideEdits(db, { passId, decision: 'approved', by })
  await applyEdits(db, { passId })
  await approvePass(db, { passId, by })
}

test('a relevance Edit with no Documents applies on a Provision and on an Initiative', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const p = await metro(e)
  const i = await initiative(db, e, { title: 'Prolungamento M1', category: 'metro', relevance: null, ...DROPPED })
  const edits = await proposeEdits(db, {
    by,
    edits: [
      { operation: 'update', target_id: p.id, confidence: 0.9, payload: { relevance: 4 } },
      { operation: 'update', target_id: i.id, confidence: 0.6, payload: { relevance: 1 } },
    ],
  })
  const ids = edits.map((edit) => edit.id)
  await decideEdits(db, { ids, decision: 'approved', by })
  await applyEdits(db, { ids })
  assert.equal(await relevanceOf('gov_provisions', p.id), 4)
  assert.equal(await relevanceOf('gov_initiatives', i.id), 1)
})

test('a relevance outside 1 to 4, or not a whole number, is refused', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const records = [await metro(e), await initiative(db, e, { title: 'Prolungamento M1', category: 'metro', relevance: null })]
  for (const record of records) {
    for (const relevance of [0, 5, 2.5, '3', null]) {
      await assert.rejects(
        proposeEdits(db, { by, edits: [{ operation: 'update', target_id: record.id, confidence: 0.9, payload: { relevance } }] }),
        /relevance .* 1 to 4/,
        String(relevance)
      )
    }
  }
})

test('a record with no relevance has a relevance Gap, a dropped one too; it always has a level', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  await metro(e)
  await initiative(db, e, { title: 'Funivia', category: 'metro', relevance: null, ...DROPPED })
  const pass = await start(e)
  const gaps = await relevanceGaps(pass.id)
  assert.deepEqual(gaps.map((g) => [g.record.title, g.outcome]), [['Metropolitana', null], ['Funivia', null]])
  await assert.rejects(recordGap(db, { gapId: gaps[0].id, by, outcome: 'no-fit', reason: 'x' }), /always has a level/)
  await assert.rejects(recordGap(db, { gapId: gaps[0].id, by, outcome: 'not-applicable', reason: 'x' }), /always has a level/)
  await assert.rejects(recordGap(db, { gapId: gaps[0].id, by, outcome: 'proposed', value: 7, confidence: 0.9 }), /1 to 4/)
})

test('judged under the current rubric a record has no relevance Gap; a new version of the rubric reopens every one', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const p = await metro(e)
  const i = await initiative(db, e, { title: 'Funivia', category: 'metro', relevance: null, ...DROPPED })
  const pass = await start(e)
  for (const g of await relevanceGaps(pass.id)) await recordGap(db, { gapId: g.id, by, outcome: 'proposed', value: 3, confidence: 0.8 })
  await closePass(pass.id)
  assert.equal(await relevanceOf('gov_provisions', p.id), 3)
  assert.equal(await relevanceOf('gov_initiatives', i.id), 3)

  const again = await start(e)
  assert.deepEqual(await relevanceGaps(again.id), [])
  await closePass(again.id)

  // The rubric both were judged by is not the one in git any more.
  await db.query(`UPDATE enrichment_gaps SET basis = '{"rubric": 0}' WHERE pass_id = $1 AND field = 'relevance'`, [pass.id])
  const third = await start(e)
  const reopened = await relevanceGaps(third.id)
  assert.deepEqual(reopened.map((g) => [g.record.title, g.record.value]), [['Metropolitana', 3], ['Funivia', 3]])

  // The same level again stands, with no Edit, and is judged under the current rubric.
  for (const g of reopened) {
    const { gap, edits } = await recordGap(db, { gapId: g.id, by, outcome: 'proposed', value: 3, confidence: 0.8 })
    assert.deepEqual([gap.outcome, edits], ['confirmed', []])
  }
  await closePass(third.id)
  assert.deepEqual(await relevanceGaps((await start(e)).id), [])
})

test('a Pass judged under a rubric that changed before its approval leaves the levels out of date', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  await metro(e)
  const pass = await start(e)
  const [gap] = await relevanceGaps(pass.id)
  await recordGap(db, { gapId: gap.id, by, outcome: 'proposed', value: 4, confidence: 0.8 })
  await db.query(`UPDATE enrichment_gaps SET basis = '{"rubric": 0}' WHERE id = $1`, [gap.id])
  await closePass(pass.id)
  assert.equal((await relevanceGaps((await start(e)).id)).length, 1)
})
