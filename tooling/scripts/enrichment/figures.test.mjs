/**
 * The row fields kept by a Pass on the most relevant records, on `figures`:
 * when their Gap is made, how each row found becomes its own Edit, and what
 * opens the Gap again. Runs against the local database, seeded, on Entities
 * and Documents made for the run.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { proposeEdits, decideEdits, applyEdits } from '../research/edits.mjs'
import { startPass, approvePass, passGaps, recordGap, answerGap, recordBrief, relevanceSet, recordRelevance, approveRelevance } from './store.mjs'
import { approvalTable } from './approval.mjs'
import { setUp, entity, provision, initiative, document, linkSource, settleOthers, cleanUp } from './test-fixtures.mjs'

let ctx
before(async () => {
  ctx = await setUp()
})
after(() => cleanUp(ctx))

const start = (e) => startPass(ctx.db, { entity: e.slug, category: 'transport-and-infrastructure', by: ctx.by })
const close = async (pass) => {
  await settleOthers(ctx, pass, 'figures')
  return approvePass(ctx.db, { passId: pass.id, by: ctx.by })
}
const figuresGaps = async (pass) => (await passGaps(ctx.db, pass.id)).filter((g) => g.field === 'figures')
const line = (e, title, relevance, more) => provision(ctx.db, e, { title, category: 'metro', relevance, icon: { mark: { text: 'M' } }, ...more })
const page = async (text, more) => (await document(ctx.db, ctx.tag, { text, ...more })).id

// Decide and apply every pending Edit of a Pass.
async function acceptAll(pass) {
  await decideEdits(ctx.db, { passId: pass.id, decision: 'approved', by: ctx.by })
  await applyEdits(ctx.db, { passId: pass.id })
}

// Set a record's relevance, as the user would with an Edit of their own.
async function setRelevance(record, relevance) {
  const { db, by } = ctx
  const [{ id }] = await proposeEdits(db, { by, edits: [{ operation: 'update', target_id: record.id, confidence: 1, payload: { relevance } }] })
  await decideEdits(db, { ids: [id], decision: 'approved', by })
  await applyEdits(db, { ids: [id] })
}

const TEXT = 'La linea ha 21 stazioni ed è lunga 15 km al 31 dicembre 2024.'
const stations = (document_id, more) => ({ label: 'Stazioni', value: 21, unit: 'stazioni', standing: 'observed', day: '2024-12-31', document_id, quote: 'ha 21 stazioni', ...more })
const length = (document_id) => ({ label: 'Lunghezza', value: 15, unit: 'km', standing: 'observed', day: '2024-12-31', document_id, quote: 'lunga 15 km' })
const found = (gap, value, more) => recordGap(ctx.db, { gapId: gap.id, by: ctx.by, outcome: 'proposed', confidence: 0.8, value, ...more })

test('figures are looked for on the two upper levels of relevance only; below, or unjudged, they do not apply, and the Gap says why', async () => {
  const e = await entity(ctx.db, ctx.tag)
  for (const [title, relevance] of [['Quattro', 4], ['Tre', 3], ['Due', 2], ['Nessuno', null]]) await line(e, title, relevance)
  await initiative(ctx.db, e, { title: 'Progetto', category: 'metro', relevance: 3 })
  const gaps = Object.fromEntries((await figuresGaps(await start(e))).map((g) => [g.record.title, [g.outcome, g.reason]]))
  assert.deepEqual(gaps, {
    Quattro: [null, null],
    Tre: [null, null],
    Progetto: [null, null],
    Due: ['not-applicable', 'relevance 2: researched from level 3'],
    Nessuno: ['not-applicable', 'relevance not judged yet'],
  })
})

test('a record moved from level 2 to 3 gets its Gap; one left where it was gets none', async () => {
  const e = await entity(ctx.db, ctx.tag)
  const p = await line(e, 'Linea', 2)
  await close(await start(e))
  const again = await start(e)
  assert.deepEqual(await figuresGaps(again), [])
  await close(again)
  await setRelevance(p, 3)
  assert.deepEqual((await figuresGaps(await start(e))).map((g) => g.outcome), [null])
})

test('a record judged at the upper levels in a Pass gets its Gap in the next one', async () => {
  const { db, by } = ctx
  const e = await entity(db, ctx.tag)
  await line(e, 'Alta', null)
  await line(e, 'Bassa', null)
  const pass = await start(e)
  const { to_judge } = await relevanceSet(db, pass.id)
  await recordRelevance(db, { passId: pass.id, by, levels: to_judge.map((r) => ({ gap_id: r.gap_id, level: r.title === 'Alta' ? 4 : 1, confidence: 0.8 })) })
  await approveRelevance(db, { passId: pass.id, by })
  await applyEdits(db, { passId: pass.id })
  await close(pass)
  assert.deepEqual((await figuresGaps(await start(e))).map((g) => [g.record.title, g.outcome]), [['Alta', null]])
})

test('each Figure found is its own Edit, shown at approval with its quote; rejecting one keeps the others', async () => {
  const { db, by } = ctx
  const e = await entity(db, ctx.tag)
  const p = await line(e, 'Linea', 4)
  const doc = await page(TEXT)
  const pass = await start(e)
  const [gap] = await figuresGaps(pass)
  await assert.rejects(found(gap, [stations(doc, { quote: 'ha 22 stazioni' })]), /quote is not in Document/)
  await assert.rejects(found(gap, [stations(undefined)]), /document_id/)
  await assert.rejects(found(gap, [stations(doc, { unit: undefined })]), /label, value, unit, standing/)

  const { edits } = await found(gap, [stations(doc), length(doc)])
  assert.deepEqual(edits.map((x) => [x.operation, x.payload.label, x.pass_id, x.gap_id]), [
    ['figure', 'Stazioni', pass.id, gap.id],
    ['figure', 'Lunghezza', pass.id, gap.id],
  ])
  const table = await approvalTable(db, pass.id)
  assert.deepEqual(table.edits.map((x) => [x.payload.label, x.gap.quote, x.gap.document.id]), [
    ['Stazioni', 'ha 21 stazioni', doc],
    ['Lunghezza', 'lunga 15 km', doc],
  ])

  await decideEdits(db, { ids: [edits[1].id], decision: 'rejected', by })
  await acceptAll(pass)
  const [after] = await figuresGaps(pass)
  assert.deepEqual(after.record.value.map((f) => [f.label, f.value]), [['Stazioni', 21]])
  assert.equal(after.outcome, 'waiting')
  assert.match(after.waiting_on, /Lunghezza 15 km was rejected/)
  // Nothing in its place: the Gap is settled, and stays so.
  assert.equal((await answerGap(db, { gapId: gap.id, by, value: [] })).gap.outcome, 'confirmed')
  await close(pass)
  assert.deepEqual(await figuresGaps(await start(e)), [])
  assert.equal((await db.query(`SELECT 1 FROM gov_record_documents WHERE provision_id = $1 AND document_id = $2`, [p.id, doc])).rowCount, 1)
})

test('once Figures are applied, a repeated Pass opens nothing until a Document is new or changed, and proposes only what is new', async () => {
  const { db } = ctx
  const e = await entity(db, ctx.tag)
  const p = await line(e, 'Linea', 4)
  const doc = await page(TEXT, { path: 'linea' })
  const pass = await start(e)
  await found((await figuresGaps(pass))[0], [stations(doc)])
  await acceptAll(pass)
  await close(pass)
  const second = await start(e)
  assert.deepEqual(await passGaps(db, second.id), [])
  await close(second)

  // A new Document of the record. The reader is given the Figures it has, and where it read before.
  const newer = await page('Dal 2026 la linea ha 23 stazioni.')
  await linkSource(db, p, newer)
  const third = await start(e)
  const [gap] = await figuresGaps(third)
  const brief = await recordBrief(db, { passId: third.id, recordId: p.id })
  assert.deepEqual(brief.figures.map((f) => [f.label, f.value, f.unit, f.standing, f.day]), [['Stazioni', 21, 'stazioni', 'observed', '2024-12-31']])
  assert.deepEqual(brief.consulted_before.filter((d) => d.fields.includes('figures')).map((d) => [d.id, d.fields]), [[doc, ['figures']]])
  const { edits } = await found(gap, [stations(doc), stations(newer, { value: 23, day: '2026-01-01', quote: 'ha 23 stazioni' })])
  assert.deepEqual(edits.map((x) => x.payload.value), [23])
  await acceptAll(third)
  await close(third)

  // The page read first says something else now.
  const changed = await page('La linea ha 20 stazioni al 31 dicembre 2024.', { path: 'linea' })
  const fourth = await start(e)
  const [reopened] = await figuresGaps(fourth)
  const { edits: [fix] } = await found(reopened, [stations(changed, { value: 20, quote: 'ha 20 stazioni' })])
  const first = brief.figures[0].id
  assert.deepEqual(fix.payload, { figure_id: first, value: 20, quote: 'ha 20 stazioni' })
  assert.deepEqual((await approvalTable(db, fourth.id)).edits.map((x) => [x.figure.label, x.figure.value]), [['Stazioni', 21]])
})

test('a Gap that found nothing lists the Documents consulted, and stays settled; a moved status opens it again', async () => {
  const { db, by } = ctx
  const e = await entity(db, ctx.tag)
  const p = await line(e, 'Linea', 3)
  const pass = await start(e)
  const [gap] = await figuresGaps(pass)
  await assert.rejects(recordGap(db, { gapId: gap.id, by, outcome: 'not-found' }), /consulted_ids/)
  await assert.rejects(found(gap, []), /the figures found/)
  await recordGap(db, { gapId: gap.id, by, outcome: 'not-found', consulted_ids: [await page('Nessun numero.')] })
  await close(pass)
  const again = await start(e)
  assert.deepEqual(await figuresGaps(again), [])
  await close(again)
  await db.query(`UPDATE gov_provisions SET status = 'suspended' WHERE id = $1`, [p.id])
  assert.equal((await figuresGaps(await start(e))).length, 1)
})
