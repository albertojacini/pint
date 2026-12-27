/**
 * The `change` Edit: adds, corrects or removes one Change of a record. Those
 * an applied Edit writes by itself are in changes.test.mjs. Runs against the
 * local database, seeded, on an Entity of its own.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { setUp, cleanUp, entity, provision, initiative, document } from '../enrichment/test-fixtures.mjs'
import { getDeliveryVerdict } from '../../../app/src/lib/domain/initiative-delivery.ts'
import { proposeEdits, decideEdits, applyEdits } from './edits.mjs'

let ctx
let e
before(async () => {
  ctx = await setUp()
  e = await entity(ctx.db, ctx.tag)
})
after(() => cleanUp(ctx))

const proposeAll = (record, edits) =>
  proposeEdits(ctx.db, { by: ctx.by, edits: edits.map((edit) => ({ operation: 'change', target_id: record.id, confidence: 0.9, ...edit })) })
const propose = async (record, payload, document_ids = []) => (await proposeAll(record, [{ payload, document_ids }]))[0]

async function accept(ids) {
  await decideEdits(ctx.db, { ids, decision: 'approved', by: ctx.by })
  return applyEdits(ctx.db, { ids })
}
// Propose, approve and apply one change Edit.
const apply = async (record, payload, document_ids) => accept([(await propose(record, payload, document_ids)).id])

const changesOf = async (record) =>
  (
    await ctx.db.query(
      `SELECT c.id, c.kind, c.date::text, c.type, c.seen, c.description, c.field, c.old_value, c.new_value, c.initiative_id,
              ARRAY(SELECT document_id FROM gov_change_documents d WHERE d.change_id = c.id ORDER BY 1) AS documents
       FROM gov_changes c WHERE c.target_id = $1 ORDER BY c.date, c.created_at`,
      [record.id]
    )
  ).rows
const page = async (text) => (await document(ctx.db, ctx.tag, { text })).id
const effort = (title, more) => initiative(ctx.db, e, { title, category: 'surface-networks', status: 'in_progress', ...more })
const thing = (title, more) => provision(ctx.db, e, { title, category: 'surface-networks', ...more })

const TEXT = 'Il 12 marzo 2024 la Giunta ha approvato il progetto. Il 5 giugno 2024 la gara è stata aggiudicata.'
const APPROVED = { kind: 'step', date: '2024-03-12', description: 'Progetto approvato dalla Giunta', quote: 'la Giunta ha approvato il progetto' }
const AWARDED = { kind: 'step', date: '2024-06-05', description: 'Gara aggiudicata', quote: 'la gara è stata aggiudicata' }

test('an applied change Edit adds the Change, with its Documents, which become sources of the record', async () => {
  const i = await effort('Tranvia')
  const doc = await page(TEXT)
  await apply(i, APPROVED, [doc])
  const [{ id: _, ...change }] = await changesOf(i)
  assert.deepEqual(change, {
    kind: 'step', date: '2024-03-12', type: 'actual', seen: false, description: 'Progetto approvato dalla Giunta',
    field: null, old_value: null, new_value: null, initiative_id: null, documents: [doc],
  })
  const { rows } = await ctx.db.query(`SELECT document_id FROM gov_record_documents WHERE initiative_id = $1`, [i.id])
  assert.deepEqual(rows.map((r) => r.document_id), [doc])
})

test('a term of a Provision that moves says what it was and what it is, and the Initiative that produced it', async () => {
  const p = await thing('Tram 1')
  const i = await effort('Riforma delle tariffe')
  const doc = await page('Dal 1 gennaio 2030 il biglietto passa da 2,20 a 2,50 euro.')
  const fare = { kind: 'parameter', date: '2030-01-01', description: 'Aumenta il biglietto', field: 'Biglietto', old_value: '2,20 €', new_value: '2,50 €', quote: 'il biglietto passa da 2,20 a 2,50 euro' }
  await assert.rejects(propose(p, { ...fare, type: 'actual' }, [doc]), /still to come: it is planned/)
  await apply(p, { ...fare, type: 'planned', initiative_id: i.id }, [doc])
  const [change] = await changesOf(p)
  assert.deepEqual([change.type, change.field, change.old_value, change.new_value, change.initiative_id], ['planned', 'Biglietto', '2,20 €', '2,50 €', i.id])
})

test('a Change is corrected, giving only what changes, and removed', async () => {
  const i = await effort('Filobus')
  const doc = await page(TEXT)
  await apply(i, { ...APPROVED, date: '2024-03-11' }, [doc])
  const [{ id }] = await changesOf(i)
  await assert.rejects(propose(i, { change_id: id, date: '2024-03-11', quote: APPROVED.quote }, [doc]), /writes nothing/)
  const other = await page('Il 12 marzo 2024 la Giunta ha approvato il progetto, dice il verbale.')
  await apply(i, { change_id: id, date: '2024-03-12', quote: '12 marzo 2024' }, [other])
  const [fixed] = await changesOf(i)
  assert.deepEqual([fixed.id, fixed.date, fixed.description, fixed.documents], [id, '2024-03-12', APPROVED.description, [doc, other].sort()])
  await apply(i, { change_id: id, kind: null })
  assert.deepEqual(await changesOf(i), [])
  await assert.rejects(propose(i, { change_id: id, kind: null }), /has no Change/)
})

test('a quote not in the Document, no Document, an unknown kind, a lifecycle date and a missing description are refused', async () => {
  const i = await effort('Metrotranvia')
  const doc = await page(TEXT)
  await assert.rejects(propose(i, { ...APPROVED, quote: 'il Consiglio ha approvato' }, [doc]), /quote is not in Document/)
  await assert.rejects(propose(i, APPROVED), /names the Documents/)
  await assert.rejects(propose(i, { ...APPROVED, kind: 'milestone' }, [doc]), /kind "milestone"/)
  for (const kind of ['first_named', 'started', 'target', 'ended']) await assert.rejects(propose(i, { ...APPROVED, kind }, [doc]), /a date of the record itself/)
  await assert.rejects(propose(i, { ...APPROVED, kind: 'other', field: 'started_on', new_value: '2024-03-12' }, [doc]), /a date of the record itself/)
  await assert.rejects(propose(i, { ...APPROVED, description: undefined }, [doc]), /description/)
  await assert.rejects(propose(i, { ...APPROVED, date: 'marzo 2024' }, [doc]), /not a day/)
  await assert.rejects(propose(i, { ...APPROVED, day: '2024-03-12' }, [doc]), /not day/)
})

test('a deadline or a cost that moved gives both values, as the record writes them', async () => {
  const i = await effort('Ciclovia')
  const doc = await page(TEXT)
  const moved = { kind: 'postponed', date: '2024-03-12', quote: APPROVED.quote }
  await assert.rejects(propose(i, { ...moved, new_value: '2027-01-01' }, [doc]), /old_value/)
  await assert.rejects(propose(i, { ...moved, old_value: '2025', new_value: '2027-01-01' }, [doc]), /YYYY-MM-DD/)
  await assert.rejects(propose(i, { ...moved, kind: 'cost', old_value: '1,2 mln', new_value: '1500000' }, [doc]), /whole units/)
  const p = await thing('Tram 2')
  await assert.rejects(propose(p, { ...moved, old_value: '2025-01-01', new_value: '2027-01-01' }, [doc]), /of an Initiative/)
})

test('a Change the record has already, or one waiting, is refused; another on the same day is not', async () => {
  const i = await effort('Passante')
  const doc = await page(TEXT)
  const waiting = await propose(i, APPROVED, [doc])
  await assert.rejects(propose(i, APPROVED, [doc]), /waiting/)
  await accept([waiting.id])
  await assert.rejects(propose(i, { ...APPROVED, description: 'Via libera della Giunta' }, [doc]), /already has/)
  await apply(i, { ...APPROVED, kind: 'other', description: 'Protesta dei residenti' }, [doc])
  await apply(i, AWARDED, [doc])
  assert.equal((await changesOf(i)).length, 3)
})

test('the original deadline supplied by hand is the first one the verdict reports', async () => {
  const i = await effort('Linea 4', { target_on: '2024-12-31' })
  const verdict = async () => {
    const changes = (await changesOf(i)).map((c) => ({ kind: c.kind, date: c.date, oldValue: c.old_value, newValue: c.new_value }))
    const { firstDeadline, moves } = getDeliveryVerdict({ status: 'in_progress', targetOn: '2024-12-31', endedOn: null, plannedCost: null, actualCost: null }, changes, [], '2025-02-01')
    return { firstDeadline, moves }
  }
  assert.deepEqual(await verdict(), { firstDeadline: '2024-12-31', moves: 0 })
  const doc = await page('La linea, promessa per il 2015, aprirà nel 2024.')
  await apply(i, { kind: 'postponed', date: '2014-06-01', old_value: '2015-04-30', new_value: '2024-12-31', quote: 'promessa per il 2015' }, [doc])
  assert.deepEqual(await verdict(), { firstDeadline: '2015-04-30', moves: 1 })
})

test('a move read in a Document and the one its own Edit writes are one Change, whichever is applied first', async () => {
  const doc = await page('Il 5 marzo 2024 il termine è passato dal 30 giugno 2024 al 31 dicembre 2026.')
  const move = { payload: { kind: 'postponed', date: '2024-03-05', old_value: '2024-06-30', new_value: '2026-12-31', quote: 'Il 5 marzo 2024 il termine è passato' }, document_ids: [doc] }
  const replace = { operation: 'update', payload: { target_on: '2026-12-31' }, document_ids: [doc] }
  for (const [title, edits] of [['Ponte A', [move, replace]], ['Ponte B', [replace, move]]]) {
    const i = await effort(title, { target_on: '2024-06-30' })
    await accept((await proposeAll(i, edits)).map((x) => x.id))
    assert.deepEqual((await changesOf(i)).map((c) => [c.date, c.seen, c.old_value, c.new_value]), [['2024-03-05', false, '2024-06-30', '2026-12-31']])
  }
})

test('a status that moves the same way twice is two Changes', async () => {
  const doc = await page('Sospeso e poi riattivato')
  const p = await thing('Bike sharing', { status: 'active', ends_on: null })
  for (const [status, dated] of [['suspended', '2023-01-01'], ['active', '2023-02-01'], ['suspended', '2024-01-01']]) {
    const [{ id }] = await proposeAll(p, [{ operation: 'status', payload: { status }, document_ids: [doc], dated }])
    await accept([id])
  }
  assert.deepEqual((await changesOf(p)).map((c) => c.new_value), ['suspended', 'active', 'suspended'])
})

test('a deadline moved in steps is as many Changes as its steps, whichever is applied first', async () => {
  const doc = await page('Il termine, 2024, è passato al 2026 e poi al 2028.')
  const step = (date, old_value, new_value) => ({ payload: { kind: 'postponed', date, old_value, new_value, quote: 'è passato al 2026 e poi al 2028' }, document_ids: [doc] })
  const steps = [step('2023-05-01', '2024-06-30', '2026-06-30'), step('2025-05-01', '2026-06-30', '2028-06-30')]
  const replace = { operation: 'update', payload: { target_on: '2028-06-30' }, document_ids: [doc] }
  for (const [title, edits] of [['Viadotto A', [...steps, replace]], ['Viadotto B', [replace, ...steps]]]) {
    const i = await effort(title, { target_on: '2024-06-30' })
    await accept((await proposeAll(i, edits)).map((x) => x.id))
    assert.deepEqual((await changesOf(i)).map((c) => [c.date, c.new_value]), [['2023-05-01', '2026-06-30'], ['2025-05-01', '2028-06-30']], title)
  }
})

test('a deadline that moved, moved back and moved again is three Changes; the same move told twice is one', async () => {
  const i = await effort('Sottopasso')
  const doc = await page('Il termine è cambiato più volte')
  const moved = (date, old_value, new_value) => ({ payload: { kind: 'postponed', date, old_value, new_value, quote: 'cambiato più volte' }, document_ids: [doc] })
  const [a, b] = ['2025-01-01', '2026-01-01']
  await assert.rejects(proposeAll(i, [moved('2021-01-01', a, b), moved('2021-02-01', a, b)]), /waiting/)
  await accept((await proposeAll(i, [moved('2021-01-01', a, b), moved('2022-01-01', b, a), moved('2023-01-01', a, b)])).map((x) => x.id))
  assert.deepEqual((await changesOf(i)).map((c) => c.new_value), [b, a, b])
})

test('a status applied with days out of order still leaves a Change each time', async () => {
  const doc = await page('Sospeso e riattivato, in disordine')
  const p = await thing('Navetta', { status: 'active', ends_on: null })
  for (const [status, dated] of [['suspended', '2024-06-10'], ['active', '2024-06-01'], ['suspended', '2024-07-01']]) {
    const [{ id }] = await proposeAll(p, [{ operation: 'status', payload: { status }, document_ids: [doc], dated }])
    await accept([id])
  }
  assert.equal((await changesOf(p)).length, 3)
})
