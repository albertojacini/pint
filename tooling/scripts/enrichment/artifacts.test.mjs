/**
 * The row field `artifacts`: the tables of a record, proposed by a Pass and
 * kept up with the years. What it shares with every open-ended field is tested
 * on figures.test.mjs. Runs against the local database, seeded, on Entities and
 * Documents made for the run.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { decideEdits, applyEdits } from '../research/edits.mjs'
import { startPass, approvePass, passGaps, recordGap, answerGap, recordBrief } from './store.mjs'
import { approvalTable, writeArtifactSheet } from './approval.mjs'
import { setUp, entity, provision, initiative, document, settleOthers, cleanUp } from './test-fixtures.mjs'

let ctx
before(async () => {
  ctx = await setUp()
})
after(() => cleanUp(ctx))

const start = (e) => startPass(ctx.db, { entity: e.slug, category: 'transport-and-infrastructure', by: ctx.by })
const close = async (pass) => {
  await settleOthers(ctx, pass, 'artifacts')
  return approvePass(ctx.db, { passId: pass.id, by: ctx.by })
}
const artifactsGaps = async (pass) => (await passGaps(ctx.db, pass.id)).filter((g) => g.field === 'artifacts')
const page = async (text) => (await document(ctx.db, ctx.tag, { text })).id
const found = (gap, value) => recordGap(ctx.db, { gapId: gap.id, by: ctx.by, outcome: 'proposed', confidence: 0.8, value })
const line = (e, title, more) => provision(ctx.db, e, { title, category: 'metro', relevance: 4, icon: { mark: { text: 'M' } }, ...more })

async function acceptAll(pass) {
  await decideEdits(ctx.db, { passId: pass.id, decision: 'approved', by: ctx.by })
  await applyEdits(ctx.db, { passId: pass.id })
}

const LAST = new Date().getFullYear() - 1
// Riders per year up to `end`.
const riders = (end, document_ids) => ({
  title: 'Passeggeri per anno',
  type: 'series',
  content: {
    columns: [{ key: 'period', label: 'Anno' }, { key: 'riders', label: 'Passeggeri', unit: 'milioni' }],
    rows: [end - 2, end - 1, end].map((y) => ({ period: String(y), riders: y - 1980 })),
  },
  as_of: `${end}-12-31`,
  note: 'Dal foglio dei passeggeri',
  document_ids,
})
// Lives with citizens still, with nothing else of it to look for but its status.
const RUNNING = { status: 'active', ends_on: null }

test('artifacts are looked for on both kinds of record at the two upper levels; below they do not apply', async () => {
  const e = await entity(ctx.db, ctx.tag)
  await line(e, 'Linea', { relevance: 3 })
  await line(e, 'Fermata', { relevance: 2 })
  await initiative(ctx.db, e, { title: 'Prolungamento', category: 'metro', relevance: 4 })
  const gaps = Object.fromEntries((await artifactsGaps(await start(e))).map((g) => [g.record.title, g.outcome]))
  assert.deepEqual(gaps, { Linea: null, Prolungamento: null, Fermata: 'not-applicable' })
})

test('each table found is its own Edit, shown with the Documents it is built from and drawn in the preview', async () => {
  const { db, by } = ctx
  const e = await entity(db, ctx.tag)
  const p = await line(e, 'Linea')
  const [one, two] = [await page('Passeggeri 2023'), await page('Passeggeri 2024')]
  const pass = await start(e)
  const [gap] = await artifactsGaps(pass)
  await assert.rejects(found(gap, [riders(LAST, undefined)]), /document_ids/)
  await assert.rejects(found(gap, [{ ...riders(LAST, [one]), note: undefined }]), /title, type, content, as_of, note/)
  await assert.rejects(found(gap, [{ ...riders(LAST, [one]), content: { columns: riders(LAST).content.columns, rows: [{ period: '2024' }] } }]), /does not match the columns/)
  const trains = {
    title: 'Treni', type: 'table', as_of: '2024-01-01', note: 'Dalla pagina', document_ids: [one],
    content: { columns: [{ key: 'model', label: 'Modello' }, { key: 'trains', label: 'Treni' }], rows: [{ model: 'Leonardo', trains: 30 }] },
  }
  const { edits } = await found(gap, [riders(LAST, [one, two]), trains])
  assert.deepEqual(edits.map((x) => [x.operation, x.payload.title, x.document_ids, x.gap_id]), [
    ['artifact', 'Passeggeri per anno', [one, two], gap.id],
    ['artifact', 'Treni', [one], gap.id],
  ])
  const table = await approvalTable(db, pass.id)
  assert.deepEqual(table.edits.map((x) => x.gap.cited.map((d) => d.id)), [[one, two], [one]])
  const file = await writeArtifactSheet(db, table, { out: join(mkdtempSync(join(tmpdir(), 'pint-')), 'sheet.html') })
  const html = readFileSync(file, 'utf8')
  for (const shown of ['Linea', 'Passeggeri per anno', '<svg', 'Leonardo', edits[0].id]) assert.ok(html.includes(shown), `the preview has no ${shown}`)

  await decideEdits(db, { ids: [edits[1].id], decision: 'rejected', by })
  await acceptAll(pass)
  const [after] = await artifactsGaps(pass)
  assert.deepEqual(after.record.value.map((a) => a.title), ['Passeggeri per anno'])
  assert.match(after.waiting_on, /Treni.*was rejected/)
  assert.equal((await answerGap(db, { gapId: gap.id, by, value: [] })).gap.outcome, 'confirmed')
  assert.equal((await db.query(`SELECT 1 FROM gov_record_documents WHERE provision_id = $1 AND document_id = ANY($2)`, [p.id, [one, two]])).rowCount, 2)
  assert.equal(await writeArtifactSheet(db, await approvalTable(db, pass.id)), null)
})

test('a series that ends before the last full year is looked at again while its record is not over', async () => {
  const { db, by } = ctx
  const e = await entity(db, ctx.tag)
  const behind = await line(e, 'Indietro', RUNNING)
  await line(e, 'Aggiornata', RUNNING)
  await line(e, 'Chiusa')
  const doc = await page('Passeggeri')
  const settleStatus = async (pass) => {
    for (const g of (await passGaps(db, pass.id, { outcome: 'open' })).filter((g) => ['status', 'ends_on'].includes(g.field))) {
      await recordGap(db, { gapId: g.id, by, outcome: 'not-found', consulted_ids: [doc] })
    }
  }
  const pass = await start(e)
  for (const gap of await artifactsGaps(pass)) await found(gap, [riders(gap.record.title === 'Aggiornata' ? LAST : LAST - 1, [doc])])
  await acceptAll(pass)
  await settleStatus(pass)
  await close(pass)

  const second = await start(e)
  const gaps = await artifactsGaps(second)
  assert.deepEqual(gaps.map((g) => g.record.title), ['Indietro'])
  const brief = await recordBrief(db, { passId: second.id, recordId: behind.id })
  assert.deepEqual(brief.artifacts.map((a) => [a.title, a.as_of]), [['Passeggeri per anno', `${LAST - 1}-12-31`]])
  assert.deepEqual(brief.consulted_before.filter((d) => d.fields.includes('artifacts')).map((d) => d.id), [doc])

  // Nothing newer: the same table, no Edit.
  assert.equal((await found(gaps[0], [riders(LAST - 1, [doc])])).gap.outcome, 'confirmed')
  // A newer year: one Edit that replaces the content, and one Artifact after it.
  const newer = await page('Passeggeri, un anno in più')
  const [was] = gaps[0].record.value
  const { edits } = await found(gaps[0], [riders(LAST, [newer])])
  assert.deepEqual(edits.map((x) => [x.operation, x.payload.artifact_id, x.payload.content.rows.length]), [['artifact', was.id, 3]])
  assert.deepEqual((await approvalTable(db, second.id)).edits.map((x) => x.artifact.as_of), [`${LAST - 1}-12-31`])
  await acceptAll(second)
  const [{ record }] = await artifactsGaps(second)
  assert.deepEqual(record.value.map((a) => [a.id, a.content.rows.at(-1).period]), [[was.id, String(LAST)]])
  await settleStatus(second)
  await close(second)
  assert.deepEqual(await artifactsGaps(await start(e)), [])
})

test('a series by quarter reaches the end of the last full year only with its last quarter', async () => {
  const { db, by } = ctx
  const e = await entity(db, ctx.tag)
  const doc = await page('Trimestri')
  for (const title of ['Terzo', 'Quarto']) await line(e, title, { ...RUNNING, starts_on: '2000-01-01' })
  const pass = await start(e)
  for (const gap of await artifactsGaps(pass)) {
    const period = `${LAST}-Q${gap.record.title === 'Terzo' ? 3 : 4}`
    const table = riders(LAST, [doc])
    await found(gap, [{ ...table, content: { ...table.content, rows: [{ period, riders: 1 }] } }])
  }
  await acceptAll(pass)
  for (const g of (await passGaps(db, pass.id, { outcome: 'open' })).filter((g) => ['status', 'ends_on'].includes(g.field))) {
    await recordGap(db, { gapId: g.id, by, outcome: 'not-found', consulted_ids: [doc] })
  }
  await close(pass)
  assert.deepEqual((await artifactsGaps(await start(e))).map((g) => g.record.title), ['Terzo'])
})
