/**
 * The `figure` Edit: adds, corrects or removes one Figure of a record. Runs
 * against the local database, seeded, on an Entity of its own.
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

const propose = async (record, payload, document_ids = []) =>
  (await proposeEdits(ctx.db, { by: ctx.by, edits: [{ operation: 'figure', target_id: record.id, confidence: 0.9, payload, document_ids }] }))[0]

// Propose, approve and apply one figure Edit.
async function apply(record, payload, document_ids) {
  const { db, by } = ctx
  const { id } = await propose(record, payload, document_ids)
  await decideEdits(db, { ids: [id], decision: 'approved', by })
  return (await applyEdits(db, { ids: [id] }))[0]
}

const figuresOf = async (record) =>
  (
    await ctx.db.query(
      `SELECT id, label, value::float8 AS value, unit, standing, day::text, position, document_id FROM gov_figures
       WHERE provision_id = $1 OR initiative_id = $1 ORDER BY position, day`,
      [record.id]
    )
  ).rows
const told = async (record) => (await figuresOf(record)).map((f) => [f.label, f.value, f.unit, f.standing, f.day])
const sourcesOf = async (record) =>
  (await ctx.db.query(`SELECT document_id FROM gov_record_documents WHERE provision_id = $1 OR initiative_id = $1`, [record.id])).rows.map((r) => r.document_id)

const page = async (text) => (await document(ctx.db, ctx.tag, { text })).id
const line = (title) => provision(ctx.db, e, { title, category: 'metro' })

const FARE = { label: 'Biglietto ordinario', value: 2.2, unit: '€', standing: 'observed', day: '2024-01-09', quote: 'il biglietto costa 2,20 euro' }

test('an applied figure Edit adds the Figure, and its Document becomes a source of the record', async () => {
  const p = await line('Tariffe')
  const doc = await page('Dal 9 gennaio 2024 il biglietto costa 2,20 euro.')
  await apply(p, FARE, [doc])
  const [figure] = await figuresOf(p)
  assert.deepEqual({ ...figure, id: null }, { id: null, label: 'Biglietto ordinario', value: 2.2, unit: '€', standing: 'observed', day: '2024-01-09', position: 0, document_id: doc })
  assert.deepEqual(await sourcesOf(p), [doc])
})

test('an Initiative takes Figures too, and an intended one needs no day', async () => {
  const i = await initiative(ctx.db, e, { title: 'Nuova linea', category: 'metro' })
  await apply(i, { label: 'Stazioni', value: 21, unit: 'stazioni', standing: 'intended', quote: '21 stazioni' }, [await page('Avrà 21 stazioni')])
  assert.deepEqual(await told(i), [['Stazioni', 21, 'stazioni', 'intended', null]])
})

test('a newer Figure of a label keeps the older one, and takes its place in the order', async () => {
  const p = await line('Linea')
  const doc = await page('il biglietto costa 2,20 euro. Lunga 15 km. Ora il biglietto costa 2,50 euro')
  await apply(p, FARE, [doc])
  await apply(p, { label: 'Lunghezza', value: 15, unit: 'km', standing: 'observed', day: '2024-01-01', quote: 'Lunga 15 km' }, [doc])
  await apply(p, { ...FARE, value: 2.5, day: '2026-01-01', quote: 'Ora il biglietto costa 2,50 euro' }, [doc])
  assert.deepEqual((await figuresOf(p)).map((f) => [f.label, f.value, f.position]), [
    ['Biglietto ordinario', 2.2, 0],
    ['Biglietto ordinario', 2.5, 0],
    ['Lunghezza', 15, 1],
  ])
})

test('a Figure is corrected, with the Document that shows it, and removed with none', async () => {
  const p = await line('Bus')
  await apply(p, { ...FARE, value: 22 }, [await page('il biglietto costa 2,20 euro')])
  const [{ id }] = await figuresOf(p)
  const better = await page('Tariffa: 2,20 euro')
  await apply(p, { figure_id: id, value: 2.2, quote: 'Tariffa: 2,20 euro' }, [better])
  const [figure] = await figuresOf(p)
  assert.deepEqual([figure.id, figure.value, figure.day, figure.document_id], [id, 2.2, '2024-01-09', better])
  await apply(p, { figure_id: id, value: null })
  assert.deepEqual(await figuresOf(p), [])
})

test('the place of a label is chosen with no Document, for every Figure of it', async () => {
  const p = await line('Filobus')
  const doc = await page('il biglietto costa 2,20 euro, 4 linee')
  await apply(p, { label: 'Linee', value: 4, unit: 'linee', standing: 'observed', day: '2024-01-01', quote: '4 linee' }, [doc])
  await apply(p, FARE, [doc])
  await apply(p, { ...FARE, day: '2025-01-01' }, [doc])
  const linee = (await figuresOf(p)).find((f) => f.label === 'Linee')
  const fare = (await figuresOf(p)).find((f) => f.day === '2025-01-01')
  // The label that was first moves down.
  await apply(p, { figure_id: fare.id, position: 0 })
  assert.deepEqual((await figuresOf(p)).map((f) => [f.label, f.position]), [
    ['Biglietto ordinario', 0],
    ['Biglietto ordinario', 0],
    ['Linee', 1],
  ])
  // Given another label, a Figure takes that label's place.
  await apply(p, { figure_id: linee.id, label: 'Biglietto ordinario', unit: '€', quote: '4 linee' }, [doc])
  assert.deepEqual((await figuresOf(p)).map((f) => f.position), [0, 0, 0])
})

test('a Figure that is not a number, or not in its Document, is refused', async () => {
  const p = await line('Tram')
  const doc = await page('il biglietto costa 2,20 euro')
  await assert.rejects(propose(p, { ...FARE, value: '2,20' }, [doc]), /value "2,20" is not a number/)
  await assert.rejects(propose(p, { ...FARE, quote: 'il biglietto costa 3 euro' }, [doc]), /The quote is not in Document/)
  await assert.rejects(propose(p, { ...FARE, quote: undefined }, [doc]), /comes with its quote/)
  await assert.rejects(propose(p, FARE), /names the Documents that show it/)
})

test('a Figure is refused with a long label, no unit, another standing, or observed on no day', async () => {
  const p = await line('Metro')
  const doc = await page('il biglietto costa 2,20 euro')
  await assert.rejects(propose(p, { ...FARE, label: 'Prezzo del biglietto ordinario urbano per adulti' }, [doc]), /at most 5 words/)
  await assert.rejects(propose(p, { ...FARE, unit: ' ' }, [doc]), /a Figure has a unit/)
  await assert.rejects(propose(p, { ...FARE, standing: 'promised' }, [doc]), /standing "promised"/)
  await assert.rejects(propose(p, { ...FARE, day: undefined }, [doc]), /an observed Figure says the day/)
  await assert.rejects(propose(p, { ...FARE, day: '2024' }, [doc]), /day "2024" is not a day/)
  await assert.rejects(propose(p, { ...FARE, source: 'x' }, [doc]), /not source/)
})

test('one Figure per label, standing and day: a second is refused, waiting or applied, and one label has one unit', async () => {
  const p = await line('Navetta')
  const doc = await page('il biglietto costa 2,20 euro')
  const waiting = await propose(p, FARE, [doc])
  await assert.rejects(propose(p, { ...FARE, value: 3 }, [doc]), /already has a figure Edit waiting/)
  await decideEdits(ctx.db, { ids: [waiting.id], decision: 'approved', by: ctx.by })
  await applyEdits(ctx.db, { ids: [waiting.id] })
  await assert.rejects(propose(p, { ...FARE, value: 3 }, [doc]), /already has .*correct it \(figure_id\)/)
  await assert.rejects(propose(p, { ...FARE, day: '2025-01-01', unit: 'centesimi' }, [doc]), /is in €/)
})

test("a correction names a Figure of the record, and changes something", async () => {
  const [p, other] = [await line('Funivia'), await line('Battello')]
  const doc = await page('il biglietto costa 2,20 euro')
  await apply(p, FARE, [doc])
  const [{ id }] = await figuresOf(p)
  await assert.rejects(propose(other, { figure_id: id, value: null }), /has no Figure/)
  await assert.rejects(propose(p, { figure_id: id, value: 2.2, quote: FARE.quote }, [doc]), /writes nothing/)
})

test('a merge keeps the Figures of both records, one of two on the same label, standing and day', async () => {
  const [stays, goes] = [await line('Linea A'), await line('Linea Alfa')]
  const doc = await page('il biglietto costa 2,20 euro')
  await apply(stays, FARE, [doc])
  await apply(goes, FARE, [doc])
  await apply(goes, { ...FARE, day: '2025-01-01' }, [doc])
  const [{ id }] = await proposeEdits(ctx.db, { by: ctx.by, edits: [{ operation: 'merge', target_id: stays.id, merge_source_id: goes.id, confidence: 1 }] })
  await decideEdits(ctx.db, { ids: [id], decision: 'approved', by: ctx.by })
  await applyEdits(ctx.db, { ids: [id] })
  assert.deepEqual((await figuresOf(stays)).map((f) => f.day), ['2024-01-09', '2025-01-01'])
})
