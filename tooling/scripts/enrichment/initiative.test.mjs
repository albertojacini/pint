/**
 * The fields only an Initiative has: the day its end state was first named
 * (and the Administration it gives), its costs, and its targets. Runs against
 * the local database, seeded (`pnpm db:reset`), on Entities and Documents made
 * for the run and removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { proposeEdits, decideEdits, applyEdits } from '../research/edits.mjs'
import { startPass, passGaps, recordGap, answerGap } from './store.mjs'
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
