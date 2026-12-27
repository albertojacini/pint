/**
 * The approval of a Pass: its table, least sure first, and the contact sheet
 * of its icon Edits, drawn by the app's icon component. Runs against the local
 * database, seeded (`pnpm db:reset`), on Entities made for the run and
 * removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startPass, passGaps, recordGap } from './store.mjs'
import { approvalTable, iconSheet, writeIconSheet } from './approval.mjs'
import { setUp, entity, provision, closedFields, cleanUp } from './test-fixtures.mjs'

let ctx
before(async () => {
  ctx = await setUp()
})
after(() => cleanUp(ctx))

async function proposedPass() {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  await provision(db, e, { title: 'Parcheggi pubblici', category: 'parking', icon: { mark: { glyph: 'SquareParking' } } })
  await provision(db, e, { title: 'Parcheggi di interscambio', category: 'parking' })
  await provision(db, e, { title: 'Rete ciclabile', category: 'cycling' })
  await provision(db, e, { title: 'Impianti semaforici', category: 'traffic-control-and-information' })
  const pass = await startPass(db, { entity: e.slug, category: 'transport-and-infrastructure', by })
  const gaps = Object.fromEntries(closedFields(await passGaps(db, pass.id)).map((g) => [g.record.title, g]))
  await recordGap(db, { gapId: gaps['Rete ciclabile'].id, by, outcome: 'proposed', value: { mark: { glyph: 'Bike' } }, confidence: 0.9 })
  await recordGap(db, { gapId: gaps['Parcheggi di interscambio'].id, by, outcome: 'proposed', value: { mark: { glyph: 'SquareParking' } }, confidence: 0.6 })
  await recordGap(db, { gapId: gaps['Impianti semaforici'].id, by, outcome: 'no-fit', reason: 'No glyph for a traffic light' })
  return pass
}

test('the approval table lists the pending Edits least sure first, with their warnings, and what is left unfilled', async () => {
  const pass = await proposedPass()
  const table = await approvalTable(ctx.db, pass.id)
  assert.deepEqual(
    table.edits.map((e) => [e.gap.record.title, e.confidence, e.warnings.length]),
    [
      ['Parcheggi di interscambio', 0.6, 1],
      ['Rete ciclabile', 0.9, 0],
    ]
  )
  assert.deepEqual(table.no_fit.map((g) => [g.record.title, g.reason]), [['Impianti semaforici', 'No glyph for a traffic light']])
  assert.deepEqual(table.questions, [])
})

test('the approval table asks as many queries for many Edits as for one', async () => {
  const { db, tag, by } = ctx
  const queriesFor = async (count) => {
    const e = await entity(db, tag)
    for (let i = 0; i < count; i++) await provision(db, e, { title: `Parcheggio ${i}`, category: 'parking' })
    const pass = await startPass(db, { entity: e.slug, category: 'transport-and-infrastructure', by })
    for (const gap of (await passGaps(db, pass.id)).filter((g) => g.field === 'icon')) {
      await recordGap(db, { gapId: gap.id, by, outcome: 'proposed', value: { mark: { glyph: 'SquareParking' } }, confidence: 0.8 })
    }
    let queries = 0
    const counted = { query: (...args) => (queries++, db.query(...args)) }
    const table = await approvalTable(counted, pass.id)
    await iconSheet(counted, table)
    assert.equal(table.edits.length, count)
    return queries
  }
  assert.equal(await queriesFor(5), await queriesFor(1))
})

test('the contact sheet groups icon Edits by leaf Category, next to their siblings, and draws them', async () => {
  const pass = await proposedPass()
  const sheet = await iconSheet(ctx.db, await approvalTable(ctx.db, pass.id))
  assert.deepEqual(
    sheet.groups.map((g) => [g.category, g.rows.map((r) => [r.title, !!r.current, !!r.proposed])]),
    [
      ['Cycling', [['Rete ciclabile', false, true]]],
      [
        'Parking',
        [
          ['Parcheggi di interscambio', false, true],
          ['Parcheggi pubblici', true, false],
        ],
      ],
    ]
  )
  assert.equal(sheet.groups[0].rows[0].root, 'transport-and-infrastructure')
  // Each row is its Provision, named by id: two siblings may share a title.
  const ids = sheet.groups.flatMap((g) => g.rows.map((r) => r.id))
  assert.equal(new Set(ids.filter((id) => /^[0-9a-f-]{36}$/.test(id))).size, 3)

  const out = join(tmpdir(), `${ctx.tag}-sheet.html`)
  try {
    assert.equal(await writeIconSheet(ctx.db, await approvalTable(ctx.db, pass.id), { out }), out)
    const html = readFileSync(out, 'utf8')
    assert.match(html, /<svg/)
    assert.match(html, /Parcheggi di interscambio/)
    assert.match(html, /#1f6fb2/i) // the transport tile
    assert.match(html, /would look the same as its sibling Parcheggi pubblici/)
  } finally {
    rmSync(out, { force: true })
  }
})

test('an icon the vocabulary does not have is not drawn as nothing: the contact sheet fails', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  await provision(db, e, { title: 'Parcheggio fantasma', category: 'parking', icon: { mark: { glyph: 'NoSuchGlyph' } } })
  await provision(db, e, { title: 'Parcheggio nuovo', category: 'parking' })
  const pass = await startPass(db, { entity: e.slug, category: 'transport-and-infrastructure', by })
  const [gap] = closedFields(await passGaps(db, pass.id))
  await recordGap(db, { gapId: gap.id, by, outcome: 'proposed', value: { mark: { glyph: 'SquareParking' } }, confidence: 0.8 })
  const out = join(tmpdir(), `${tag}-unknown.html`)
  try {
    await assert.rejects(writeIconSheet(db, await approvalTable(db, pass.id), { out }))
  } finally {
    rmSync(out, { force: true })
  }
})
