/**
 * The fields only an Initiative has: the day its end state was first named
 * (and the Administration it gives), its costs, and its targets. Runs against
 * the local database, seeded (`pnpm db:reset`), on Entities and Documents made
 * for the run and removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { proposeEdits, decideEdits, applyEdits } from '../research/edits.mjs'
import { startPass, passGaps, recordGap, answerGap, targetOptions } from './store.mjs'
import { approvalTable } from './approval.mjs'
import { setUp, entity, provision, initiative, administration, document, cleanUp } from './test-fixtures.mjs'

let ctx
before(async () => {
  ctx = await setUp()
})
after(() => cleanUp(ctx))

const row = async (table, id) => (await ctx.db.query(`SELECT * FROM ${table} WHERE id = $1`, [id])).rows[0]

// Propose Edits, approve and apply them. @returns the Edits applied.
async function applied(edits) {
  const { db, by } = ctx
  const proposed = await proposeEdits(db, { by, edits })
  await decideEdits(db, { ids: proposed.map((e) => e.id), decision: 'approved', by })
  return applyEdits(db, { ids: proposed.map((e) => e.id) })
}

test('applying a first-named day sets the Administration in office that day; with none that day it is refused', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const before = await administration(db, e, { from: '2011-06-01', to: '2016-06-20' })
  const now = await administration(db, e, { from: '2016-06-20' })
  const i = await initiative(db, e, { title: 'Prolungamento M5', category: 'surface-networks' })
  const { id: doc } = await document(db, tag, { text: 'Il prolungamento della M5 fu annunciato il 3 marzo 2015.' })
  const firstNamed = (day) => ({ operation: 'update', target_id: i.id, confidence: 0.8, payload: { first_named_on: day }, document_ids: [doc] })

  await applied([firstNamed('2015-03-03')])
  assert.equal((await row('gov_initiatives', i.id)).administration_id, before.id)
  await applied([firstNamed('2016-06-20')])
  assert.equal((await row('gov_initiatives', i.id)).administration_id, now.id)

  await assert.rejects(proposeEdits(db, { by, edits: [firstNamed('2010-01-01')] }), /No Administration of .* in office on 2010-01-01/)
})

test('costs are whole units of a currency: a cost names its currency, a fraction or a negative is refused', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const i = await initiative(db, e, { title: 'Riqualificazione piazzale', category: 'surface-networks' })
  const { id: doc } = await document(db, tag, { text: 'Il Comune stanzia 1.200.000 euro; spesi finora 300.000 euro.' })
  const update = (payload, target = i) => proposeEdits(db, { by, edits: [{ operation: 'update', target_id: target.id, confidence: 0.8, payload, document_ids: [doc] }] })

  await assert.rejects(update({ planned_cost: 1200000 }), /currency/)
  await assert.rejects(update({ planned_cost: 1200000.5, currency: 'EUR' }), /whole/)
  await assert.rejects(update({ actual_cost: -3, currency: 'EUR' }), /whole/)
  await assert.rejects(update({ planned_cost: 1200000, currency: 'euro' }), /ISO 4217/)
  const p = await provision(db, e, { title: 'Piazzale', category: 'surface-networks' })
  await assert.rejects(update({ planned_cost: 1200000, currency: 'EUR' }, p), /not planned_cost/)

  await applied([{ operation: 'update', target_id: i.id, confidence: 0.8, payload: { planned_cost: 1200000, actual_cost: 300000, currency: 'EUR' }, document_ids: [doc] }])
  const done = await row('gov_initiatives', i.id)
  assert.deepEqual([Number(done.planned_cost), Number(done.actual_cost), done.currency], [1200000, 300000, 'EUR'])
  await assert.rejects(update({ planned_cost: 1200000 }), /writes nothing/)
  // The record has its currency now: a later cost needs none.
  const [later] = await update({ actual_cost: 350000 })
  assert.deepEqual(later.payload, { actual_cost: 350000 })
})

// An Initiative's targets, as "provision title: effect", sorted.
const targets = async (i) =>
  (
    await ctx.db.query(
      `SELECT p.title, t.effect FROM gov_initiative_provisions t JOIN gov_provisions p ON p.id = t.provision_id WHERE t.initiative_id = $1`,
      [i.id]
    )
  ).rows
    .map((t) => `${t.title}: ${t.effect}`)
    .sort()

test('a target Edit adds, changes or removes one target of an Initiative, which may be a Provision of another Entity', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const other = await entity(db, tag, 'Monza')
  const i = await initiative(db, e, { title: 'Prolungamento M5', category: 'surface-networks' })
  const m5 = await provision(db, e, { title: 'M5', category: 'surface-networks' })
  const bus = await provision(db, other, { title: 'Linea z221', category: 'surface-networks' })
  const { id: doc } = await document(db, tag, { text: 'La M5 arriverà a Monza; la linea z221 sarà soppressa.' })
  const target = (provision_id, effect, more = {}) => ({ operation: 'target', target_id: i.id, confidence: 0.7, payload: { provision_id, effect }, document_ids: [doc], ...more })

  const [added] = await applied([target(m5.id, 'creates'), target(bus.id, 'ends')])
  assert.equal(added.target_table, 'gov_initiatives')
  assert.deepEqual(await targets(i), ['Linea z221: ends', 'M5: creates'])
  const sources = (await db.query(`SELECT document_id FROM gov_record_documents WHERE initiative_id = $1`, [i.id])).rows
  assert.deepEqual(sources.map((s) => s.document_id), [doc])

  await applied([target(m5.id, 'changes')])
  assert.deepEqual(await targets(i), ['Linea z221: ends', 'M5: changes'])
  // Removing a target that was never right names no Document.
  await applied([target(bus.id, null, { document_ids: [] })])
  assert.deepEqual(await targets(i), ['M5: changes'])
})

test('a target Edit is refused when a record is missing, the effect is not one, or it writes a row there is already', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const i = await initiative(db, e, { title: 'Ciclabile Monza', category: 'surface-networks' })
  const p = await provision(db, e, { title: 'Ciclabile viale Monza', category: 'cycling' })
  const { id: doc } = await document(db, tag, { text: 'Nasce la ciclabile di viale Monza.' })
  const propose = (edit) => proposeEdits(db, { by, edits: [{ operation: 'target', target_id: i.id, confidence: 0.7, document_ids: [doc], ...edit }] })
  const missing = '00000000-0000-4000-8000-000000000000'

  await assert.rejects(propose({ payload: { provision_id: missing, effect: 'creates' } }), /No Provision/)
  await assert.rejects(propose({ target_id: p.id, payload: { provision_id: p.id, effect: 'creates' } }), /Initiative/)
  await assert.rejects(propose({ payload: { provision_id: p.id, effect: 'improves' } }), /creates, changes or ends/)
  await assert.rejects(propose({ payload: { provision_id: p.id, effect: 'creates' }, document_ids: [] }), /document_ids/)
  await assert.rejects(propose({ payload: { provision_id: p.id, effect: null } }), /not a target/)

  const [first] = await propose({ payload: { provision_id: p.id, effect: 'creates' } })
  await assert.rejects(propose({ payload: { provision_id: p.id, effect: 'changes' } }), /already has a target Edit waiting/)
  await decideEdits(db, { ids: [first.id], decision: 'approved', by })
  await applyEdits(db, { ids: [first.id] })
  await assert.rejects(propose({ payload: { provision_id: p.id, effect: 'creates' } }), /already/)
})

const ROOT = 'transport-and-infrastructure'
const INITIATIVE_FIELDS = ['first_named_on', 'planned_cost', 'actual_cost', 'targets']

// A Pass over one new Entity's records. @returns { e, pass, gaps, gap: (title, field) => gap }
async function passOver(make) {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  await make(e)
  const pass = await startPass(db, { entity: e.slug, category: ROOT, by })
  const gaps = await passGaps(db, pass.id)
  return { e, pass, gaps, gap: (title, field) => gaps.find((g) => g.record.title === title && g.field === field) }
}

test("a Pass makes Gaps for an Initiative's first-named day, costs and targets when empty; costs again while it is not over", async () => {
  const { db } = ctx
  const { gaps } = await passOver(async (e) => {
    await initiative(db, e, { title: 'A nuova', category: 'surface-networks' })
    const p = await provision(db, e, { title: 'Tram 7', category: 'surface-networks' })
    const b = await initiative(db, e, { title: 'B in corso', category: 'surface-networks', status: 'in_progress', first_named_on: '2015-01-01', planned_cost: 10, actual_cost: 5, currency: 'EUR' })
    const c = await initiative(db, e, { title: 'C consegnata', category: 'surface-networks', status: 'delivered', first_named_on: '2015-01-01', planned_cost: 10, actual_cost: 12, currency: 'EUR' })
    for (const i of [b, c]) await db.query(`INSERT INTO gov_initiative_provisions (initiative_id, provision_id, effect) VALUES ($1, $2, 'creates')`, [i.id, p.id])
  })
  assert.deepEqual(
    gaps
      .filter((g) => INITIATIVE_FIELDS.includes(g.field))
      .map((g) => `${g.record.title}: ${g.field}`)
      .sort(),
    ['A nuova: actual_cost', 'A nuova: first_named_on', 'A nuova: planned_cost', 'A nuova: targets', 'B in corso: actual_cost', 'B in corso: planned_cost']
  )
})

test('a first-named day proposes its Edit when an Administration covers it, and waits for an answer when none does', async () => {
  const { db, tag, by } = ctx
  const { e, gap } = await passOver(async (e) => {
    await administration(db, e, { from: '2016-06-20' })
    await initiative(db, e, { title: 'Nuova', category: 'surface-networks' })
    await initiative(db, e, { title: 'Vecchia', category: 'surface-networks' })
  })
  const { id: doc } = await document(db, tag, { text: 'Il progetto fu presentato il 3 marzo 2018. Il primo annuncio risale al 5 maggio 2009.' })

  const { gap: proposed, edits: [edit] } = await recordGap(db, {
    gapId: gap('Nuova', 'first_named_on').id,
    by,
    outcome: 'proposed',
    value: '2018-03-03',
    confidence: 0.8,
    document_id: doc,
    quote: 'presentato il 3 marzo 2018',
  })
  assert.equal(proposed.outcome, 'proposed')
  assert.deepEqual(edit.payload, { first_named_on: '2018-03-03' })

  const { gap: waiting, edits: none } = await recordGap(db, {
    gapId: gap('Vecchia', 'first_named_on').id,
    by,
    outcome: 'proposed',
    value: '2009-05-05',
    confidence: 0.8,
    document_id: doc,
    quote: 'Il primo annuncio risale al 5 maggio 2009',
  })
  assert.deepEqual(none, [])
  assert.equal(waiting.outcome, 'waiting')
  assert.equal(waiting.waiting_for, 'answer')
  assert.match(waiting.waiting_on, /No Administration of .* in office on 2009-05-05/)
  assert.equal(waiting.value, '2009-05-05')
})

test('an answered first-named day with no Administration that day waits, asking for one, and proposes nothing', async () => {
  const { db, tag, by } = ctx
  const { gap } = await passOver(async (e) => {
    await administration(db, e, { from: '2016-06-20' })
    await initiative(db, e, { title: 'Antica', category: 'surface-networks' })
  })
  const { id: doc } = await document(db, tag, { text: 'Il primo annuncio risale al 5 maggio 2009.' })
  const answered = await answerGap(db, { gapId: gap('Antica', 'first_named_on').id, by, value: '2009-05-05', document_ids: [doc] })
  assert.deepEqual(answered.edits, [])
  assert.deepEqual([answered.gap.outcome, answered.gap.waiting_for], ['waiting', 'answer'])
  assert.doesNotMatch(answered.gap.waiting_on, /undefined/)
  assert.match(answered.gap.waiting_on, /No Administration of .* in office on 2009-05-05.*Antica/)
})

test('a cost is proposed in whole euros, with its currency when the record has none', async () => {
  const { db, tag, by } = ctx
  const { gap } = await passOver((e) => initiative(db, e, { title: 'Piazzale', category: 'surface-networks', status: 'in_progress' }))
  const { id: doc } = await document(db, tag, { text: 'Il Comune finanzia la sua quota di 1.200.000 euro.' })
  const { edits: [edit] } = await recordGap(db, {
    gapId: gap('Piazzale', 'planned_cost').id,
    by,
    outcome: 'proposed',
    value: 1200000,
    confidence: 0.7,
    document_id: doc,
    quote: 'la sua quota di 1.200.000 euro',
  })
  assert.deepEqual(edit.payload, { planned_cost: 1200000, currency: 'EUR' })
})

test('targets are proposed one Edit each, with their own quote; one rejected puts the Gap back to waiting and leaves the others', async () => {
  const { db, tag, by } = ctx
  let m5, bus
  const { gap } = await passOver(async (e) => {
    await initiative(db, e, { title: 'Prolungamento M5', category: 'surface-networks' })
    m5 = await provision(db, e, { title: 'M5', category: 'surface-networks' })
    bus = await provision(db, await entity(db, tag, 'Monza'), { title: 'Linea z221', category: 'surface-networks' })
  })
  const passId = gap('Prolungamento M5', 'targets').pass_id
  assert.deepEqual((await targetOptions(db, { passId })).map((p) => p.title), ['M5'])
  const monza = (await db.query(`SELECT slug FROM gov_entities WHERE id = $1`, [bus.entity_id])).rows[0].slug
  assert.deepEqual((await targetOptions(db, { passId, entity: monza })).map((p) => [p.title, p.entity]), [['Linea z221', `Monza ${tag}`]])
  const { id: a } = await document(db, tag, { text: 'La linea M5 arriverà fino a Monza Bettola.' })
  const { id: b } = await document(db, tag, { text: 'Con la M5 a Monza la linea z221 sarà soppressa.' })
  const targetsGap = gap('Prolungamento M5', 'targets')
  const value = [
    { provision_id: m5.id, effect: 'changes', document_id: a, quote: 'La linea M5 arriverà fino a Monza' },
    { provision_id: bus.id, effect: 'ends', document_id: b, quote: 'la linea z221 sarà soppressa' },
  ]
  await assert.rejects(
    recordGap(db, { gapId: targetsGap.id, by, outcome: 'proposed', confidence: 0.7, value: [{ ...value[0], quote: 'arriverà a Lecco' }] }),
    /quote is not in Document/
  )
  await assert.rejects(recordGap(db, { gapId: targetsGap.id, by, outcome: 'proposed', confidence: 0.7, value: [{ provision_id: m5.id, effect: 'changes' }] }), /document_id/)

  const { gap: proposed, edits } = await recordGap(db, { gapId: targetsGap.id, by, outcome: 'proposed', confidence: 0.7, value })
  assert.equal(proposed.outcome, 'proposed')
  assert.deepEqual(
    edits.map((e) => [e.operation, e.payload, e.document_ids]),
    [
      ['target', { provision_id: m5.id, effect: 'changes' }, [a]],
      ['target', { provision_id: bus.id, effect: 'ends' }, [b]],
    ]
  )
  const { edits: shown } = await approvalTable(db, proposed.pass_id)
  assert.deepEqual(
    shown.map((e) => [e.provision.title, e.gap.quote, e.gap.document.url.length > 0]),
    [
      ['M5', 'La linea M5 arriverà fino a Monza', true],
      ['Linea z221', 'la linea z221 sarà soppressa', true],
    ]
  )
  // The same outcome again writes nothing.
  assert.deepEqual((await recordGap(db, { gapId: targetsGap.id, by, outcome: 'proposed', confidence: 0.7, value })).edits, [])

  await decideEdits(db, { ids: [edits[0].id], decision: 'approved', by })
  await decideEdits(db, { ids: [edits[1].id], decision: 'rejected', by })
  await applyEdits(db, { ids: [edits[0].id] })
  const [after] = (await passGaps(db, proposed.pass_id)).filter((g) => g.id === targetsGap.id)
  assert.equal(after.outcome, 'waiting')
  assert.match(after.waiting_on, /Linea z221.*rejected/)
  assert.deepEqual(after.record.value, [{ provision_id: m5.id, effect: 'changes' }])

  // The user's answer: no target for the bus line after all, the M5 one kept.
  const answered = await answerGap(db, { gapId: targetsGap.id, by, value: [{ provision_id: m5.id, effect: 'changes' }], document_ids: [a] })
  assert.equal(answered.gap.outcome, 'confirmed')
})
