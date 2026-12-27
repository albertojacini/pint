/**
 * Relevance, a judged field on four levels: its Edits, which need no
 * Documents; the Gap of a record not judged yet; what a new version of the
 * rubric reopens; and the set judged together and approved as a ranked list. Runs against the local database, seeded
 * (`pnpm db:reset`), on Entities made for the run and removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { proposeEdits, decideEdits, applyEdits, pendingEdits, approveThrough } from '../research/edits.mjs'
import { startPass, passGaps, recordGap, approvePass, relevanceSet, recordRelevance, moveRelevance, approveRelevance } from './store.mjs'
import { approvalTable } from './approval.mjs'
import { setUp, entity, provision, initiative, document, closedFields, cleanUp } from './test-fixtures.mjs'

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

// Settle every open Gap but relevance as not applicable.
async function settleOthers(passId) {
  const { db, by } = ctx
  for (const g of (await passGaps(db, passId, { outcome: 'open' })).filter((g) => g.field !== 'relevance')) {
    await recordGap(db, { gapId: g.id, by, outcome: 'not-applicable', reason: 'Non serve alla prova' })
  }
}

// Give every open relevance Gap of a Pass the same level, the other Gaps settled first. @returns the Gaps.
async function judgeAll(passId, level) {
  const { db, by } = ctx
  await settleOthers(passId)
  const open = (await relevanceGaps(passId)).filter((g) => !g.outcome)
  return recordRelevance(db, { passId, by, levels: open.map((g) => ({ gap_id: g.id, level, confidence: 0.8 })) })
}

async function closePass(passId) {
  const { db, by } = ctx
  await settleOthers(passId)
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
  // One Gap at a time, before the read fields or before its set, it is not judged.
  await assert.rejects(recordGap(db, { gapId: gaps[0].id, by, outcome: 'proposed', value: 4, confidence: 0.9 }), /whole root together/)
  const levels = gaps.map((g) => ({ gap_id: g.id, level: 3, confidence: 0.8 }))
  await assert.rejects(recordRelevance(db, { passId: pass.id, by, levels }), /read Gaps? with no outcome/)
  await assert.rejects(moveRelevance(db, { passId: pass.id, recordId: gaps[0].record_id, level: 2, by }), /not judged yet/)
})

test('judged under the current rubric a record has no relevance Gap; a new version of the rubric reopens every one', async () => {
  const { db, tag } = ctx
  const e = await entity(db, tag)
  const p = await metro(e)
  const i = await initiative(db, e, { title: 'Funivia', category: 'metro', relevance: null, ...DROPPED })
  const pass = await start(e)
  await judgeAll(pass.id, 3)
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
  assert.deepEqual((await judgeAll(third.id, 3)).map((g) => [g.outcome, g.edit]), [['confirmed', null], ['confirmed', null]])
  await closePass(third.id)
  assert.deepEqual(await relevanceGaps((await start(e)).id), [])
})

test('a Pass judged under a rubric that changed before its approval leaves the levels out of date', async () => {
  const { db, tag } = ctx
  const e = await entity(db, tag)
  await metro(e)
  const pass = await start(e)
  const [gap] = await judgeAll(pass.id, 4)
  await db.query(`UPDATE enrichment_gaps SET basis = '{"rubric": 0}' WHERE id = $1`, [gap.id])
  await closePass(pass.id)
  assert.equal((await relevanceGaps((await start(e)).id)).length, 1)
})

// ----------------------------------------------------------------------------
// The set judged together, and its approval
// ----------------------------------------------------------------------------

// A Pass over a network, one of its lines, an extension of it and a small
// service, none judged, each with a few read Gaps.
async function networkPass() {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const network = await metro(e, { tagline: 'Rete metropolitana', description: null })
  await provision(db, e, { title: 'Linea M1', category: 'metro', icon: ICON, relevance: null, parent_id: network.id })
  await provision(db, e, { title: 'Bici rubate', category: 'cycling', icon: ICON, relevance: null })
  await provision(db, e, { title: 'Tram', category: 'surface-networks', icon: ICON, relevance: 3 })
  const extension = await initiative(db, e, { title: 'Prolungamento M1', category: 'metro', relevance: null, ...DROPPED, planned_cost: 1000000, currency: 'EUR' })
  const pass = await start(e)
  const gap = async (title, field) => (await passGaps(db, pass.id)).find((g) => g.record.title === title && g.field === field)
  return { e, pass, network, extension, gap, by }
}

// Give the network the description its Pass proposes and the extension its target, and settle the rest.
async function settleRead({ pass, network, gap }) {
  const { db, tag, by } = ctx
  const { id: doc } = await document(db, tag, { text: 'La metropolitana ha cinque linee. Il prolungamento della M1 estende la rete.' })
  await recordGap(db, { gapId: (await gap('Metropolitana', 'description')).id, by, outcome: 'proposed', value: 'Cinque linee.', confidence: 0.9, cited_ids: [doc] })
  await recordGap(db, {
    gapId: (await gap('Prolungamento M1', 'targets')).id, by, outcome: 'proposed', confidence: 0.9,
    value: [{ provision_id: network.id, effect: 'changes', document_id: doc, quote: 'estende la rete' }],
  })
  for (const g of (await passGaps(db, pass.id, { outcome: 'open' })).filter((g) => g.field !== 'relevance')) {
    await recordGap(db, { gapId: g.id, by, outcome: 'not-applicable', reason: 'Non serve alla prova' })
  }
}

const LEVELS = { Metropolitana: 4, 'Linea M1': 3, 'Prolungamento M1': 3, 'Bici rubate': 1 }
const judged = (set) => set.to_judge.map((r) => ({ gap_id: r.gap_id, level: LEVELS[r.title], confidence: 0.8, reason: `Perché ${r.title}` }))
const ranked = (table) => table.relevance.levels.map((l) => [l.level, l.records.map((r) => `${r.title}${r.edit_id ? '' : ' (stands)'}`)])

test('the relevance set holds every open relevance Gap of the root with what the judge needs, as the Pass would leave it', async () => {
  const { db } = ctx
  const p = await networkPass()
  // Judged after the read fields: refused before.
  await assert.rejects(relevanceSet(db, p.pass.id), /read Gaps? with no outcome/)
  await settleRead(p)

  const set = await relevanceSet(db, p.pass.id)
  const of = Object.fromEntries(set.to_judge.map((r) => [r.title, r]))
  assert.deepEqual(Object.keys(of).sort(), ['Bici rubate', 'Linea M1', 'Metropolitana', 'Prolungamento M1'])
  // The description and the target are only proposed yet, and are there all the same.
  assert.deepEqual([of.Metropolitana.kind, of.Metropolitana.tagline, of.Metropolitana.description, of.Metropolitana.status], ['provision', 'Rete metropolitana', 'Cinque linee.', 'ended'])
  assert.deepEqual(of.Metropolitana.children, ['Linea M1'])
  assert.equal(of['Linea M1'].parent, 'Metropolitana')
  assert.deepEqual(of['Prolungamento M1'].targets, [{ title: 'Metropolitana', effect: 'changes' }])
  assert.equal(of['Prolungamento M1'].planned_cost, 1000000)
  assert.equal(of['Prolungamento M1'].documents, 0)
  // The one already judged is there to be consistent with.
  assert.deepEqual(set.standing.map((r) => [r.title, r.level]), [['Tram', 3]])
})

test('a set is proposed whole, one record is moved to another level, and approving applies one Edit per record', async () => {
  const { db, by } = ctx
  const p = await networkPass()
  await settleRead(p)
  const set = await relevanceSet(db, p.pass.id)
  const levels = judged(set)

  // Judged together: a set that leaves a record out, or holds a wrong level, records nothing.
  await assert.rejects(recordRelevance(db, { passId: p.pass.id, by, levels: levels.slice(1) }), /every open relevance Gap/)
  await assert.rejects(recordRelevance(db, { passId: p.pass.id, by, levels: levels.map((l, i) => (i ? l : { ...l, level: 9 })) }), /1 to 4/)
  assert.equal((await relevanceSet(db, p.pass.id)).to_judge.length, 4)

  await recordRelevance(db, { passId: p.pass.id, by, levels })
  assert.deepEqual((await relevanceSet(db, p.pass.id)).to_judge, [])
  const before = await approvalTable(db, p.pass.id)
  assert.deepEqual(ranked(before), [
    [4, ['Metropolitana']],
    [3, ['Linea M1', 'Prolungamento M1', 'Tram (stands)']],
    [1, ['Bici rubate']],
  ])
  assert.equal(before.relevance.levels[0].records[0].reason, 'Perché Metropolitana')
  // Decided on the list, not in the table of the other Edits, nor by a line drawn in it.
  assert.ok(before.edits.length > 0 && before.edits.every((e) => !('relevance' in e.payload)))
  await approveThrough(db, { passId: p.pass.id, editId: before.edits.at(-1).id, by })
  const pending = await pendingEdits(db, { passId: p.pass.id })
  assert.equal(pending.length, 4)
  assert.ok(pending.every((e) => 'relevance' in e.payload))
  await assert.rejects(approveThrough(db, { passId: p.pass.id, editId: pending[0].id, by }), /not a pending Edit of Pass/)

  // Moved before approval: its Edit is replaced, still pending.
  const { edits: [moved] } = await moveRelevance(db, { passId: p.pass.id, recordId: p.extension.id, level: 2, by })
  assert.deepEqual([moved.payload, moved.state], [{ relevance: 2 }, 'pending'])
  assert.deepEqual(ranked(await approvalTable(db, p.pass.id)), [
    [4, ['Metropolitana']],
    [3, ['Linea M1', 'Tram (stands)']],
    [2, ['Prolungamento M1']],
    [1, ['Bici rubate']],
  ])
  const tram = closedFields(await passGaps(db, p.pass.id)).find((g) => g.record.title === 'Tram')
  assert.equal(tram, undefined)
  await assert.rejects(moveRelevance(db, { passId: p.pass.id, recordId: p.pass.id, level: 2, by }), /no relevance Gap/)

  const approved = await approveRelevance(db, { passId: p.pass.id, by })
  assert.equal(approved.length, 4)
  await applyEdits(db, { passId: p.pass.id })
  await approvePass(db, { passId: p.pass.id, by })
  assert.equal(await relevanceOf('gov_provisions', p.network.id), 4)
  assert.equal(await relevanceOf('gov_initiatives', p.extension.id), 2)

  // One applied Edit per record, each traced to its Pass and its Gap.
  const { rows } = await db.query(
    `SELECT e.target_id, g.record_id, g.field, e.document_ids FROM research_edits e JOIN enrichment_gaps g ON g.id = e.gap_id AND g.pass_id = e.pass_id
     WHERE e.pass_id = $1 AND e.state = 'applied' AND e.payload ? 'relevance'`,
    [p.pass.id]
  )
  assert.equal(rows.length, 4)
  assert.equal(new Set(rows.map((r) => r.target_id)).size, 4)
  assert.ok(rows.every((r) => r.target_id === r.record_id && r.field === 'relevance' && !r.document_ids.length))
})

test('a level moved back to the one the record has stands, with no Edit', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const p = await metro(e, { relevance: 3 })
  const first = await start(e)
  await closePass(first.id)
  // Judged by a Pass under an older rubric, so judged again.
  await db.query(
    `INSERT INTO enrichment_gaps (pass_id, record_table, record_id, field, outcome, value, basis) VALUES ($1, 'gov_provisions', $2, 'relevance', 'proposed', '3', '{"rubric": 0}')`,
    [first.id, p.id]
  )
  const pass = await start(e)
  const set = await relevanceSet(db, pass.id)
  assert.equal(set.to_judge[0].level, 3)
  await recordRelevance(db, { passId: pass.id, by, levels: [{ gap_id: set.to_judge[0].gap_id, level: 4, confidence: 0.6 }] })
  assert.equal((await approvalTable(db, pass.id)).relevance.levels[0].records[0].was, 3)
  const { gap, edits } = await moveRelevance(db, { passId: pass.id, recordId: p.id, level: 3, by })
  assert.deepEqual([gap.outcome, edits], ['confirmed', []])
  // Nothing is left to approve, so there is no list.
  assert.equal((await approvalTable(db, pass.id)).relevance, null)
  await closePass(pass.id)
  assert.deepEqual(await relevanceGaps((await start(e)).id), [])
})
