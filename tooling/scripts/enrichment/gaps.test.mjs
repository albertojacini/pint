/**
 * How a Gap ends, how its Edit is decided, when a Pass closes, and what a
 * repeated Pass makes. Runs against the local database, seeded
 * (`pnpm db:reset`), on Entities made for the run and removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { decideEdits, applyEdits, pendingEdits } from '../research/edits.mjs'
import { startPass, passGaps, recordGap, answerGap, approvePass, passReport } from './store.mjs'
import { setUp, entity, provision, closedFields, cleanUp } from './test-fixtures.mjs'

let ctx
before(async () => {
  ctx = await setUp()
})
after(() => cleanUp(ctx))

const ROOT = 'transport-and-infrastructure'

// An Entity with Provisions under the root, and its Pass. @returns { e, pass, gaps: { [title]: gap } }
async function passOver(titles) {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  for (const [title, category] of titles) await provision(db, e, { title, category })
  const pass = await startPass(db, { entity: e.slug, category: ROOT, by })
  const gaps = Object.fromEntries(closedFields(await passGaps(db, pass.id)).map((g) => [g.record.title, g]))
  return { e, pass, gaps }
}

test('a proposed icon proposes its Edit, carrying the Pass and the Gap; saying it again writes nothing, saying another replaces it', async () => {
  const { db, by } = ctx
  const { pass, gaps } = await passOver([['Rete ciclabile', 'cycling']])
  const gap = gaps['Rete ciclabile']
  const icon = { mark: { glyph: 'Bike' } }
  const { gap: proposed, edits: [edit] } = await recordGap(db, { gapId: gap.id, by, outcome: 'proposed', value: icon, confidence: 0.9 })
  assert.equal(proposed.outcome, 'proposed')
  assert.deepEqual(proposed.value, icon)
  assert.equal(edit.pass_id, pass.id)
  assert.equal(edit.gap_id, gap.id)
  assert.equal(edit.state, 'pending')
  assert.deepEqual(edit.payload, { icon })

  const again = await recordGap(db, { gapId: gap.id, by, outcome: 'proposed', value: icon, confidence: 0.9 })
  assert.deepEqual(again.edits, [])
  assert.equal((await pendingEdits(db, { passId: pass.id })).length, 1)

  // Saying something else withdraws the pending Edit; the Gap takes the new outcome.
  const { gap: replaced, edits: [next] } = await recordGap(db, { gapId: gap.id, by, outcome: 'proposed', value: { mark: { glyph: 'Bus' } }, confidence: 0.5 })
  assert.deepEqual(replaced.value, { mark: { glyph: 'Bus' } })
  assert.equal(replaced.outcome, 'proposed')
  assert.deepEqual((await pendingEdits(db, { passId: pass.id })).map((e) => e.id), [next.id])
  const { rows } = await db.query(`SELECT state FROM research_edits WHERE id = $1`, [edit.id])
  assert.equal(rows[0].state, 'rejected')
  // Withdrawn by its proposer, not rejected by the user: the Gap never waited for an answer.
  const log = (await passReport(db, pass.id)).log.map((l) => l.action)
  assert.ok(log.includes('edit.withdrawn'))
  assert.ok(!log.includes('gap.waiting'))
  assert.ok(!log.includes('edit.rejected'))

  // An approved Edit is the user's decision: the Gap says nothing else.
  await decideEdits(db, { ids: [next.id], decision: 'approved', by })
  await assert.rejects(recordGap(db, { gapId: gap.id, by, outcome: 'no-fit', reason: 'x' }), /approved Edit/)
})

test('an icon outside the vocabulary proposes nothing and leaves the Gap open', async () => {
  const { db, by } = ctx
  const { gaps } = await passOver([['Monopattini', 'shared-and-electric-mobility']])
  const gap = gaps['Monopattini']
  await assert.rejects(recordGap(db, { gapId: gap.id, by, outcome: 'proposed', value: { mark: { glyph: 'Unicorn' } }, confidence: 0.5 }), /vocabulary/)
  const [still] = closedFields(await passGaps(db, gap.pass_id))
  assert.equal(still.outcome, null)
  assert.equal(still.edit, null)
})

test('a judged Gap is proposed or no fit, never not found; each outcome says what it must', async () => {
  const { db, by } = ctx
  const { gaps } = await passOver([['Impianti semaforici', 'traffic-control-and-information']])
  const gap = gaps['Impianti semaforici']
  const doc = (await db.query(`SELECT id FROM sou_documents LIMIT 1`)).rows[0]?.id
  await assert.rejects(recordGap(db, { gapId: gap.id, by, outcome: 'not-found', consulted_ids: doc ? [doc] : [] }), /judged/)
  await assert.rejects(recordGap(db, { gapId: gap.id, by, outcome: 'no-fit' }), /missing vocabulary entry/)
  await assert.rejects(recordGap(db, { gapId: gap.id, by, outcome: 'waiting', waiting_for: 'answer' }), /question/)
  await assert.rejects(recordGap(db, { gapId: gap.id, by, outcome: 'not-applicable' }), /reason/)
  await assert.rejects(recordGap(db, { gapId: gap.id, by, outcome: 'proposed', confidence: 0.5 }), /value/)

  const { gap: noFit } = await recordGap(db, { gapId: gap.id, by, outcome: 'no-fit', reason: 'No glyph for a traffic light' })
  assert.equal(noFit.outcome, 'no-fit')
  assert.equal(noFit.reason, 'No glyph for a traffic light')
  const { gap: waiting } = await recordGap(db, { gapId: gap.id, by, outcome: 'waiting', waiting_for: 'answer', waiting_on: 'Is the ATM logo right here?' })
  assert.deepEqual([waiting.outcome, waiting.waiting_for, waiting.reason], ['waiting', 'answer', null])
})

test('a rejected value puts its Gap back to waiting for an answer; the right value becomes the Edit, the user its proposer', async () => {
  const { db, by } = ctx
  const { pass, gaps } = await passOver([['Rete tranviaria', 'surface-networks']])
  const gap = gaps['Rete tranviaria']
  const { edits: [edit] } = await recordGap(db, { gapId: gap.id, by: 'enrichment-pass', outcome: 'proposed', value: { mark: { glyph: 'Bus' } }, confidence: 0.4 })
  await decideEdits(db, { ids: [edit.id], decision: 'rejected', by })

  const [rejected] = closedFields(await passGaps(db, pass.id))
  assert.equal(rejected.outcome, 'waiting')
  assert.equal(rejected.waiting_for, 'answer')
  assert.match(rejected.waiting_on, /rejected/)
  assert.equal(rejected.edit.state, 'rejected')

  const answered = await answerGap(db, { gapId: gap.id, value: { mark: { glyph: 'TramFront' } }, by })
  assert.equal(answered.gap.outcome, 'proposed')
  assert.equal(answered.edits[0].state, 'approved')
  assert.equal(answered.edits[0].proposed_by, by)
  assert.equal(answered.edits[0].decided_by, by)
  await applyEdits(db, { passId: pass.id })
  const { rows } = await db.query(`SELECT icon FROM gov_provisions WHERE id = $1`, [gap.record_id])
  assert.deepEqual(rows[0].icon, { mark: { glyph: 'TramFront' } })
})

test('a Pass closes only when no Edit is pending and every Gap has an outcome', async () => {
  const { db, by } = ctx
  const { pass, gaps } = await passOver([
    ['Rete ciclabile', 'cycling'],
    ['Impianti semaforici', 'traffic-control-and-information'],
  ])
  await assert.rejects(approvePass(db, { passId: pass.id, by }), /2 Gaps with no outcome/)
  const { edits: [edit] } = await recordGap(db, { gapId: gaps['Rete ciclabile'].id, by, outcome: 'proposed', value: { mark: { glyph: 'Bike' } }, confidence: 0.9 })
  await recordGap(db, { gapId: gaps['Impianti semaforici'].id, by, outcome: 'no-fit', reason: 'No glyph for a traffic light' })
  await assert.rejects(approvePass(db, { passId: pass.id, by }), /1 pending Edit/)
  await decideEdits(db, { passId: pass.id, decision: 'approved', by })
  await assert.rejects(approvePass(db, { passId: pass.id, by }), /not applied/)
  await applyEdits(db, { ids: [edit.id] })

  const approved = await approvePass(db, { passId: pass.id, by })
  assert.equal(approved.open, false)
  const report = await passReport(db, pass.id)
  // Not applicable: the open-ended fields, on records of little relevance.
  const { 'not-applicable': _, ...counts } = report.counts
  assert.deepEqual(counts, { open: 0, proposed: 1, confirmed: 0, 'not-found': 0, 'no-fit': 1, waiting: 0 })
  assert.deepEqual(
    report.log.filter((l) => !/, not applicable: /.test(l.message)).map((l) => l.action),
    ['pass.started', 'gap.opened', 'gap.opened', 'gap.proposed', 'edit.proposed', 'gap.no-fit', 'edit.approved', 'edit.applied', 'pass.approved']
  )
  await assert.rejects(recordGap(db, { gapId: gaps['Rete ciclabile'].id, by, outcome: 'no-fit', reason: 'x' }), /approved/)
})

test('a repeated Pass with nothing changed writes nothing; a changed vocabulary reopens a no fit', async () => {
  const { db, by } = ctx
  const { e, pass, gaps } = await passOver([
    ['Rete ciclabile', 'cycling'],
    ['Impianti semaforici', 'traffic-control-and-information'],
  ])
  await recordGap(db, { gapId: gaps['Rete ciclabile'].id, by, outcome: 'proposed', value: { mark: { glyph: 'Bike' } }, confidence: 0.9 })
  await recordGap(db, { gapId: gaps['Impianti semaforici'].id, by, outcome: 'no-fit', reason: 'No glyph for a traffic light' })
  await decideEdits(db, { passId: pass.id, decision: 'approved', by })
  await applyEdits(db, { passId: pass.id })
  await approvePass(db, { passId: pass.id, by })

  const again = await startPass(db, { entity: e.slug, category: ROOT, by })
  assert.notEqual(again.id, pass.id)
  const report = await passReport(db, again.id)
  assert.deepEqual(report.gaps, [])
  assert.deepEqual(report.edits, [])
  assert.deepEqual(report.log.map((l) => l.action), ['pass.started'])
  await approvePass(db, { passId: again.id, by })

  // The vocabulary the no fit rested on is not the one in git any more.
  await db.query(`UPDATE enrichment_gaps SET basis = '{"vocabulary": "older"}' WHERE id = $1`, [gaps['Impianti semaforici'].id])
  const third = await startPass(db, { entity: e.slug, category: ROOT, by })
  assert.deepEqual((await passGaps(db, third.id)).map((g) => g.record.title), ['Impianti semaforici'])
})
