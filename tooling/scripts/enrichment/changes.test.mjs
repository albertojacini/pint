/**
 * The row field `changes`: the steps of an effort and the moved terms of a
 * Provision, read by a Pass. What it shares with every open-ended field is
 * tested on figures.test.mjs. Runs against the local database, seeded, on
 * Entities and Documents made for the run.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { decideEdits, applyEdits } from '../research/edits.mjs'
import { startPass, approvePass, passGaps, recordGap, answerGap, recordBrief } from './store.mjs'
import { approvalTable } from './approval.mjs'
import { setUp, entity, provision, initiative, document, linkSource, settleOthers, cleanUp } from './test-fixtures.mjs'

let ctx
before(async () => {
  ctx = await setUp()
})
after(() => cleanUp(ctx))

const start = (e) => startPass(ctx.db, { entity: e.slug, category: 'transport-and-infrastructure', by: ctx.by })
const close = async (pass) => {
  await settleOthers(ctx, pass, 'changes')
  return approvePass(ctx.db, { passId: pass.id, by: ctx.by })
}
const changesGaps = async (pass) => (await passGaps(ctx.db, pass.id)).filter((g) => g.field === 'changes')
const page = async (text, more) => (await document(ctx.db, ctx.tag, { text, ...more })).id
const found = (gap, value) => recordGap(ctx.db, { gapId: gap.id, by: ctx.by, outcome: 'proposed', confidence: 0.8, value })
// An Initiative that is over, so its other fields are not looked at again.
const effort = (e, title, more) =>
  initiative(ctx.db, e, { title, category: 'metro', status: 'delivered', relevance: 4, target_on: '2026-12-31', ...more })

async function acceptAll(pass) {
  await decideEdits(ctx.db, { passId: pass.id, decision: 'approved', by: ctx.by })
  await applyEdits(ctx.db, { passId: pass.id })
}
const TEXT = 'Il 12 marzo 2024 la Giunta ha approvato il progetto. Il 5 giugno 2024 la gara è stata aggiudicata.'
const approved = (document_id) => ({ kind: 'step', date: '2024-03-12', description: 'Progetto approvato dalla Giunta', document_id, quote: 'la Giunta ha approvato il progetto' })
const awarded = (document_id) => ({ kind: 'step', date: '2024-06-05', description: 'Gara aggiudicata', document_id, quote: 'la gara è stata aggiudicata' })

test('changes are looked for on both kinds of record at the two upper levels; below they do not apply', async () => {
  const e = await entity(ctx.db, ctx.tag)
  await provision(ctx.db, e, { title: 'Tram', category: 'metro', relevance: 3 })
  await provision(ctx.db, e, { title: 'Bus', category: 'metro', relevance: 2 })
  await effort(e, 'Linea nuova')
  const gaps = Object.fromEntries((await changesGaps(await start(e))).map((g) => [g.record.title, g.outcome]))
  assert.deepEqual(gaps, { Tram: null, 'Linea nuova': null, Bus: 'not-applicable' })
})

test('each Change found is its own Edit, shown with its quote; rejecting one keeps the others', async () => {
  const { db, by } = ctx
  const e = await entity(db, ctx.tag)
  const i = await effort(e, 'Tranvia')
  const doc = await page(TEXT)
  const pass = await start(e)
  const [gap] = await changesGaps(pass)
  await assert.rejects(found(gap, [{ ...approved(doc), quote: 'il Consiglio ha approvato' }]), /quote is not in Document/)
  await assert.rejects(found(gap, [{ ...approved(doc), date: undefined }]), /kind, date/)
  const { edits } = await found(gap, [approved(doc), awarded(doc)])
  assert.deepEqual(edits.map((x) => [x.operation, x.payload.description, x.pass_id, x.gap_id]), [
    ['change', 'Progetto approvato dalla Giunta', pass.id, gap.id],
    ['change', 'Gara aggiudicata', pass.id, gap.id],
  ])
  assert.deepEqual((await approvalTable(db, pass.id)).edits.map((x) => [x.gap.quote, x.gap.document.id]), [
    ['la Giunta ha approvato il progetto', doc],
    ['la gara è stata aggiudicata', doc],
  ])
  await decideEdits(db, { ids: [edits[1].id], decision: 'rejected', by })
  await acceptAll(pass)
  const [after] = await changesGaps(pass)
  assert.deepEqual(after.record.value.map((c) => [c.kind, c.date, c.description]), [['step', '2024-03-12', 'Progetto approvato dalla Giunta']])
  assert.match(after.waiting_on, /Gara aggiudicata.*was rejected/)
  assert.equal((await answerGap(db, { gapId: gap.id, by, value: [] })).gap.outcome, 'confirmed')
  assert.equal((await db.query(`SELECT 1 FROM gov_record_documents WHERE initiative_id = $1 AND document_id = $2`, [i.id, doc])).rowCount, 1)
})

test('a repeated Pass opens nothing until a Document is new, and then proposes only what the timeline lacks', async () => {
  const { db } = ctx
  const e = await entity(db, ctx.tag)
  const p = await provision(db, e, { title: 'Passante', category: 'metro', relevance: 4, icon: { mark: { text: 'S' } } })
  const doc = await page(TEXT)
  const pass = await start(e)
  await found((await changesGaps(pass))[0], [approved(doc)])
  await acceptAll(pass)
  await close(pass)
  const second = await start(e)
  assert.deepEqual(await changesGaps(second), [])
  await close(second)

  const newer = await page(TEXT + ' Aggiornamento.')
  await linkSource(db, p, newer)
  const third = await start(e)
  const brief = await recordBrief(db, { passId: third.id, recordId: p.id })
  assert.deepEqual(brief.changes.map((c) => [c.kind, c.date, c.type, c.description]), [['step', '2024-03-12', 'actual', 'Progetto approvato dalla Giunta']])
  const [gap] = await changesGaps(third)
  assert.equal((await found(gap, [approved(newer)])).gap.outcome, 'confirmed')
  assert.deepEqual((await found(gap, [approved(newer), awarded(newer)])).edits.map((x) => x.payload.description), ['Gara aggiudicata'])
})

test('the day of a move Pint had only seen is corrected once a Document states it', async () => {
  const { db } = ctx
  const e = await entity(db, ctx.tag)
  const i = await effort(e, 'Ponte')
  await db.query(
    `INSERT INTO gov_changes (target_type, target_id, kind, field, old_value, new_value, date, seen) VALUES ('initiative', $1, 'postponed', 'target_on', '2024-06-30', '2026-12-31', '2026-02-10', true)`,
    [i.id]
  )
  const doc = await page('Il 5 marzo 2024 il termine è passato dal 30 giugno 2024 al 31 dicembre 2026.')
  const pass = await start(e)
  const [gap] = await changesGaps(pass)
  const { edits } = await found(gap, [{ kind: 'postponed', date: '2024-03-05', old_value: '2024-06-30', new_value: '2026-12-31', document_id: doc, quote: 'Il 5 marzo 2024 il termine è passato' }])
  assert.deepEqual(edits[0].payload, { change_id: gap.record.value[0].id, date: '2024-03-05', seen: false, quote: 'Il 5 marzo 2024 il termine è passato' })
  assert.deepEqual((await approvalTable(db, pass.id)).edits.map((x) => x.change.date), ['2026-02-10'])
  await acceptAll(pass)
  assert.deepEqual((await changesGaps(pass))[0].record.value.map((c) => [c.date, c.seen]), [['2024-03-05', false]])
})

test('a planned Change becomes actual once a Document says it happened, on its day or another', async () => {
  const { db } = ctx
  const e = await entity(db, ctx.tag)
  const i = await effort(e, 'Stazione')
  for (const [date, description] of [['2024-03-12', 'Apre il cantiere'], ['2024-06-01', 'Apre l’atrio']]) {
    await db.query(`INSERT INTO gov_changes (target_type, target_id, kind, date, type, description) VALUES ('initiative', $1, 'step', $2, 'planned', $3)`, [i.id, date, description])
  }
  const doc = await page(TEXT)
  const pass = await start(e)
  const [gap] = await changesGaps(pass)
  const [opening, hall] = gap.record.value
  const quoted = { kind: 'step', document_id: doc, quote: 'Il 5 giugno 2024' }
  assert.equal((await found(gap, [{ ...quoted, date: '2024-03-12', type: 'planned' }])).gap.outcome, 'confirmed')
  await found(gap, [{ ...quoted, date: '2024-03-12' }, { ...quoted, date: '2024-06-05', change_id: hall.id }])
  await acceptAll(pass)
  assert.deepEqual((await changesGaps(pass))[0].record.value.map((c) => [c.id, c.date, c.type, c.description]), [
    [opening.id, '2024-03-12', 'actual', 'Apre il cantiere'],
    [hall.id, '2024-06-05', 'actual', 'Apre l’atrio'],
  ])
})
