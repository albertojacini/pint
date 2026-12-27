/**
 * The `artifact` Edit: creates, replaces the content of, or removes one
 * Artifact of a record. Runs against the local database, seeded, on an Entity
 * of its own.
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
  (await proposeEdits(ctx.db, { by: ctx.by, edits: [{ operation: 'artifact', target_id: record.id, confidence: 0.9, payload, document_ids }] }))[0]

async function applyEdit(edit) {
  const { db, by } = ctx
  const [{ id }] = await proposeEdits(db, { by, edits: [{ confidence: 0.9, ...edit }] })
  await decideEdits(db, { ids: [id], decision: 'approved', by })
  return (await applyEdits(db, { ids: [id] }))[0]
}
const apply = (record, payload, document_ids) => applyEdit({ operation: 'artifact', target_id: record.id, payload, document_ids })

const artifactsOf = async (record) =>
  (
    await ctx.db.query(
      `SELECT a.id, a.title, a.description, a.type, a.content, a.as_of::text, a.note, l.id AS link,
              ARRAY(SELECT document_id FROM kno_artifact_sources s WHERE s.artifact_id = a.id ORDER BY 1) AS documents
       FROM kno_artifacts a JOIN gov_record_artifacts l ON l.artifact_id = a.id
       WHERE l.provision_id = $1 OR l.initiative_id = $1 ORDER BY a.title`,
      [record.id]
    )
  ).rows
const page = async (text) => (await document(ctx.db, ctx.tag, { text })).id
const line = (title) => provision(ctx.db, e, { title, category: 'metro' })

const riders = (...rows) => ({
  columns: [{ key: 'period', label: 'Anno' }, { key: 'riders', label: 'Passeggeri', unit: 'milioni' }],
  rows: rows.map(([period, n]) => ({ period, riders: n })),
})
const RIDERS = { title: 'Passeggeri per anno', type: 'series', content: riders(['2022', 40], ['2023', 47.5]), as_of: '2023-12-31', note: 'Dalla tabella 3 del bilancio' }
const wrong = (content, more) => ({ ...RIDERS, content, ...more })

test('an applied artifact Edit gives a Provision its table, with its Documents, which become sources of the record', async () => {
  const p = await line('Linea 1')
  const doc = await page('Bilancio')
  await apply(p, RIDERS, [doc])
  const [{ id: _, link: __, ...artifact }] = await artifactsOf(p)
  assert.deepEqual(artifact, { ...RIDERS, description: null, documents: [doc] })
  assert.equal((await ctx.db.query(`SELECT 1 FROM gov_record_documents WHERE provision_id = $1 AND document_id = $2`, [p.id, doc])).rowCount, 1)
})

test('an Initiative takes one too, free in what it measures, with a hole where no Document says', async () => {
  const i = await initiative(ctx.db, e, { title: 'Prolungamento', category: 'metro' })
  const lots = {
    title: 'Lotti',
    type: 'table',
    content: {
      columns: [{ key: 'lot', label: 'Lotto' }, { key: 'cost', label: 'Importo', unit: '€' }, { key: 'state', label: 'Stato' }],
      rows: [{ lot: 'Nord', cost: 1200000, state: 'In corso' }, { lot: 'Sud', cost: null, state: 'Da appaltare' }],
    },
    as_of: '2024-06-30',
    note: 'Un lotto per riga, dalla delibera',
  }
  await apply(i, lots, [await page('Delibera')])
  assert.deepEqual((await artifactsOf(i)).map((a) => a.content), [lots.content])
})

test('replacing the content keeps one Artifact and its link, and cites the Documents of the new table', async () => {
  const p = await line('Linea 2')
  const [old, newer] = [await page('Bilancio 2023'), await page('Bilancio 2024')]
  await apply(p, RIDERS, [old])
  const [before] = await artifactsOf(p)
  const content = riders(['2022', 40], ['2023', 47.5], ['2024', 51])
  await assert.rejects(propose(p, { artifact_id: before.id, content }, [newer]), /no as_of/)
  await assert.rejects(propose(p, { artifact_id: before.id, content: RIDERS.content, as_of: RIDERS.as_of, note: RIDERS.note }, [newer]), /writes nothing/)
  await apply(p, { artifact_id: before.id, content, as_of: '2024-12-31', note: 'Dai bilanci' }, [newer])
  const after = await artifactsOf(p)
  assert.deepEqual(after, [{ ...before, content, as_of: '2024-12-31', note: 'Dai bilanci', documents: [newer] }])
})

test('an Artifact is removed, with no Document', async () => {
  const p = await line('Linea 3')
  await apply(p, RIDERS, [await page('Bilancio')])
  const [{ id }] = await artifactsOf(p)
  await apply(p, { artifact_id: id, content: null })
  assert.equal((await ctx.db.query(`SELECT 1 FROM kno_artifacts WHERE id = $1`, [id])).rowCount, 0)
  await assert.rejects(propose(p, { artifact_id: id, content: null }), /has no Artifact/)
})

test('an Artifact with no Documents, no note or no day is refused', async () => {
  const p = await line('Linea 4')
  const doc = await page('Bilancio')
  await assert.rejects(propose(p, RIDERS), /names the Documents/)
  await assert.rejects(propose(p, { ...RIDERS, note: ' ' }, [doc]), /note on how/)
  await assert.rejects(propose(p, { ...RIDERS, as_of: '2023' }, [doc]), /not a day/)
  await assert.rejects(propose(p, { ...RIDERS, state: 'draft' }, [doc]), /not state/)
})

test('rows that do not match the columns are refused', async () => {
  const p = await line('Linea 5')
  const doc = await page('Bilancio')
  const { columns, rows } = RIDERS.content
  await assert.rejects(propose(p, wrong({ columns, rows: [...rows, { period: '2024' }] }), [doc]), /Row 3 does not match the columns: no riders/)
  await assert.rejects(propose(p, wrong({ columns, rows: [{ period: '2024', riders: 1, trains: 2 }] }), [doc]), /undeclared trains/)
  await assert.rejects(propose(p, wrong({ columns, rows: [{ period: '2024', riders: '47 milioni' }] }), [doc]), /not a number/)
  await assert.rejects(propose(p, wrong({ columns, rows: [{ period: 'x'.repeat(201), riders: 1 }] }, { type: 'table' }), [doc]), /at most 200 characters/)
  await assert.rejects(propose(p, wrong({ columns, rows: [] }), [doc]), /has rows/)
  await assert.rejects(propose(p, wrong({ columns: [...columns, columns[1]], rows }), [doc]), /same key/)
})

test('a table over the size limit is refused; one at the limit is not', async () => {
  const p = await line('Linea 6')
  const doc = await page('Bilancio')
  const table = (rows, columns) => {
    const cs = Array.from({ length: columns }, (_, i) => ({ key: `c${i}`, label: `C${i}` }))
    return { ...RIDERS, type: 'table', content: { columns: cs, rows: Array.from({ length: rows }, () => Object.fromEntries(cs.map((c, i) => [c.key, i]))) } }
  }
  await assert.rejects(propose(p, table(201, 12), [doc]), /201 rows by 12 columns/)
  await assert.rejects(propose(p, table(200, 13), [doc]), /200 rows by 13 columns/)
  await propose(p, table(200, 12), [doc])
})

test('a series has a period column, with periods of one kind in order; an unknown type is refused', async () => {
  const p = await line('Linea 7')
  const doc = await page('Bilancio')
  const { columns, rows } = RIDERS.content
  const noPeriod = { columns: [{ key: 'year', label: 'Anno' }, columns[1]], rows: rows.map((r) => ({ year: r.period, riders: r.riders })) }
  await assert.rejects(propose(p, wrong(noPeriod), [doc]), /column "period"/)
  await assert.rejects(propose(p, wrong(riders(['2022', 1], ['2023-Q1', 2])), [doc]), /all years/)
  await assert.rejects(propose(p, wrong(riders(['2023', 1], ['2022', 2])), [doc]), /from the first to the last/)
  await assert.rejects(propose(p, wrong(RIDERS.content, { type: 'evolution' }), [doc]), /type "evolution"/)
  await propose(p, wrong(noPeriod, { type: 'breakdown' }), [doc])
})

test('one Artifact per title: a second is refused, waiting or applied', async () => {
  const p = await line('Linea 8')
  const doc = await page('Bilancio')
  const { id } = await propose(p, RIDERS, [doc])
  await assert.rejects(propose(p, { ...RIDERS, title: 'passeggeri per anno' }, [doc]), /waiting/)
  await decideEdits(ctx.db, { ids: [id], decision: 'approved', by: ctx.by })
  await applyEdits(ctx.db, { ids: [id] })
  await assert.rejects(propose(p, RIDERS, [doc]), /replace its content/)
})

test('Artifacts follow their record: to the one it is merged into, or away with it', async () => {
  const [stays, goes] = [await line('Linea 9'), await line('Linea nove')]
  await apply(goes, RIDERS, [await page('Bilancio')])
  await apply(stays, { ...RIDERS, as_of: '2020-12-31', note: 'Dati più vecchi' }, [await page('Bilancio vecchio')])
  await applyEdit({ operation: 'merge', target_id: stays.id, merge_source_id: goes.id })
  const [{ id, title, note }, ...others] = await artifactsOf(stays)
  // One of a title: the one with the later data.
  assert.deepEqual([title, note, others], [RIDERS.title, RIDERS.note, []])
  await applyEdit({ operation: 'remove', target_id: stays.id })
  assert.equal((await ctx.db.query(`SELECT 1 FROM kno_artifacts WHERE id = $1`, [id])).rowCount, 0)
})
