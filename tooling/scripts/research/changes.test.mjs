/**
 * The Changes an applied Edit writes by itself. Runs against the local
 * database, seeded, on an Entity of its own.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { setUp, cleanUp, entity, provision, initiative, document } from '../enrichment/test-fixtures.mjs'
import { proposeEdits, decideEdits, applyEdits } from './edits.mjs'

let ctx
let e
before(async () => {
  ctx = await setUp()
  e = await entity(ctx.db, ctx.tag)
})
after(() => cleanUp(ctx))

// Propose, approve and apply one Edit of a record.
async function apply(record, edit) {
  const { db, by } = ctx
  const [{ id }] = await proposeEdits(db, { by, edits: [{ target_id: record.id, confidence: 0.9, operation: 'update', ...edit }] })
  await decideEdits(db, { ids: [id], decision: 'approved', by })
  await applyEdits(db, { ids: [id] })
}

const changesOf = async (record) =>
  (
    await ctx.db.query(
      `SELECT c.target_type, c.kind, c.field, c.old_value, c.new_value, c.type, c.date::text, c.seen,
              ARRAY(SELECT document_id FROM gov_change_documents d WHERE d.change_id = c.id ORDER BY 1) AS documents
       FROM gov_changes c WHERE c.target_id = $1 ORDER BY c.created_at, c.kind`,
      [record.id]
    )
  ).rows

const page = async (text) => (await document(ctx.db, ctx.tag, { text })).id

test('replacing a deadline writes one Change with both values, the Documents and the day the Document bears', async () => {
  const i = await initiative(ctx.db, e, { title: 'Ponte', category: 'surface-networks', status: 'in_progress', target_on: '2024-06-30' })
  const doc = await page('Il ponte aprirà il 31 dicembre 2026')
  await apply(i, { payload: { target_on: '2026-12-31' }, document_ids: [doc], dated: '2024-03-05' })
  assert.deepEqual(await changesOf(i), [
    { target_type: 'initiative', kind: 'postponed', field: 'target_on', old_value: '2024-06-30', new_value: '2026-12-31', type: 'actual', date: '2024-03-05', seen: false, documents: [doc] },
  ])
})

test('a status, a planned cost and the end of a Provision write theirs, one for each value replaced', async () => {
  const doc = await page('Aggiornamento')
  const i = await initiative(ctx.db, e, { title: 'Tram', category: 'surface-networks', status: 'planned', planned_cost: 1000000, currency: 'EUR' })
  await apply(i, { operation: 'status', payload: { status: 'in_progress' }, document_ids: [doc], dated: '2024-01-01' })
  await apply(i, { payload: { planned_cost: 1500000 }, document_ids: [doc], dated: '2024-01-02' })
  const p = await provision(ctx.db, e, { title: 'Dehors', category: 'cycling', status: 'active', ends_on: '2027-01-01' })
  await apply(p, { payload: { ends_on: '2028-01-01' }, document_ids: [doc], dated: '2024-01-03' })

  const told = async (r) => (await changesOf(r)).map((c) => [c.target_type, c.kind, c.field, c.old_value, c.new_value])
  assert.deepEqual(await told(i), [
    ['initiative', 'status', 'status', 'planned', 'in_progress'],
    ['initiative', 'cost', 'planned_cost', '1000000', '1500000'],
  ])
  assert.deepEqual(await told(p), [['provision', 'status', 'ends_on', '2027-01-01', '2028-01-01']])
})

test('with no day on the Document, the Change is dated by the day of fetching and marked as seen', async () => {
  const i = await initiative(ctx.db, e, { title: 'Sottopasso', category: 'surface-networks', status: 'in_progress', target_on: '2024-06-30' })
  const [older, newer] = [await page('Sottopasso, 2026'), await page('Sottopasso, fine 2026')]
  await ctx.db.query(`UPDATE sou_documents SET fetched_at = '2026-02-03T12:00:00Z' WHERE id = $1`, [older])
  await ctx.db.query(`UPDATE sou_documents SET fetched_at = '2026-02-10T12:00:00Z' WHERE id = $1`, [newer])
  await apply(i, { payload: { target_on: '2026-12-31' }, document_ids: [older, newer] })
  const [change] = await changesOf(i)
  assert.deepEqual([change.date, change.seen, change.documents], ['2026-02-10', true, [older, newer].sort()])
})

test('filling an empty field, emptying one, or replacing any other field writes no Change', async () => {
  const doc = await page('Il parco')
  const i = await initiative(ctx.db, e, { title: 'Parco', category: 'surface-networks', started_on: '2020-01-01', actual_cost: 10, currency: 'EUR' })
  await apply(i, { operation: 'status', payload: { status: 'in_progress' }, document_ids: [doc] })
  await apply(i, { payload: { target_on: '2027-01-01', planned_cost: 100 }, document_ids: [doc] })
  await apply(i, { payload: { started_on: '2020-02-01', actual_cost: 20, title: 'Parco nuovo' }, document_ids: [doc] })
  await apply(i, { payload: { target_on: null }, document_ids: [doc] })
  assert.deepEqual(await changesOf(i), [])
})

test('the day a Document bears is a day', async () => {
  const i = await initiative(ctx.db, e, { title: 'Piazza', category: 'surface-networks', target_on: '2024-06-30' })
  const doc = await page('La piazza')
  await assert.rejects(apply(i, { payload: { target_on: '2026-12-31' }, document_ids: [doc], dated: 'marzo 2024' }), /dated "marzo 2024" is not a day/)
})

test('a merge keeps one of two equal Changes, though dated by two Documents, and every other', async () => {
  const doc = await page('Il ponte aprirà il 31 dicembre 2026')
  const make = (title) => initiative(ctx.db, e, { title, category: 'surface-networks', target_on: '2024-06-30' })
  const [stays, goes] = [await make('Ponte sul Lambro'), await make('Nuovo ponte Lambro')]
  for (const [i, dated] of [[stays, '2024-03-05'], [goes, '2024-03-09']]) await apply(i, { payload: { target_on: '2026-12-31' }, document_ids: [doc], dated })
  await apply(goes, { payload: { target_on: '2027-12-31' }, document_ids: [doc], dated: '2025-03-05' })

  await apply(stays, { operation: 'merge', merge_source_id: goes.id })
  assert.deepEqual((await changesOf(stays)).map((c) => [c.old_value, c.new_value]), [['2024-06-30', '2026-12-31'], ['2026-12-31', '2027-12-31']])
})
