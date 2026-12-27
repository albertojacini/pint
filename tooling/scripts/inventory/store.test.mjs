/**
 * Runs against the local database, seeded (`pnpm db:reset`). Every Sweep the
 * file starts is started by a name unique to this run, and removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { resolveTarget, connect } from '../db/target.mjs'
import { startSweep, approveSweep, sweepReport, sweepCoverage } from './store.mjs'
import { removeSweeps } from './test-fixtures.mjs'

const ENTITY = 'comune-di-milano'
const BY = `test:${randomUUID().slice(0, 8)}`

let db

before(async () => {
  db = await connect(resolveTarget({ prod: false }))
})

after(async () => {
  // finally: an open connection would keep the test process alive.
  try {
    await removeSweeps(db, BY)
  } finally {
    await db.end()
  }
})

test('a Sweep starts on an Entity and a root Category, and is open', async () => {
  const sweep = await startSweep(db, { entity: ENTITY, category: 'transport-and-infrastructure', by: BY })
  assert.equal(sweep.entity.slug, ENTITY)
  assert.equal(sweep.category.key, 'transport-and-infrastructure')
  assert.equal(sweep.open, true)
  assert.equal(sweep.started_by, BY)
})

test('asking again while a Sweep is open resumes it', async () => {
  const first = await startSweep(db, { entity: ENTITY, category: 'education', by: BY })
  const again = await startSweep(db, { entity: ENTITY, category: 'education', by: BY })
  assert.equal(again.id, first.id)
  assert.equal(again.open, true)
})

test('once a Sweep is approved, asking again starts a new one', async () => {
  const first = await startSweep(db, { entity: ENTITY, category: 'health', by: BY })
  const approved = await approveSweep(db, { sweepId: first.id, by: BY })
  assert.equal(approved.open, false)
  assert.equal(approved.approved_by, BY)

  const next = await startSweep(db, { entity: ENTITY, category: 'health', by: BY })
  assert.notEqual(next.id, first.id)
  assert.equal(next.open, true)
})

test('an approved Sweep cannot be approved again', async () => {
  const sweep = await startSweep(db, { entity: ENTITY, category: 'labour', by: BY })
  await approveSweep(db, { sweepId: sweep.id, by: BY })
  await assert.rejects(approveSweep(db, { sweepId: sweep.id, by: BY }), /approved/)
})

test('a Category below the root is refused', async () => {
  await assert.rejects(startSweep(db, { entity: ENTITY, category: 'metro', by: BY }), /root Category/)
})

test('an unknown Entity or Category is refused', async () => {
  await assert.rejects(startSweep(db, { entity: 'comune-di-atlantide', category: 'education', by: BY }), /No Entity/)
  await assert.rejects(startSweep(db, { entity: ENTITY, category: 'astrology', by: BY }), /No Category/)
})

test('every store command is in the Sweep\'s log, and the report tells the story from it', async () => {
  const sweep = await startSweep(db, { entity: ENTITY, category: 'environment', by: BY })
  await startSweep(db, { entity: ENTITY, category: 'environment', by: `${BY}-again` })
  await approveSweep(db, { sweepId: sweep.id, by: BY })

  const report = await sweepReport(db, sweep.id)
  assert.equal(report.sweep.id, sweep.id)
  assert.equal(report.sweep.open, false)
  assert.deepEqual(
    report.log.map((line) => [line.action, line.message]),
    [
      ['sweep.started', `Sweep of Comune di Milano, Environment, started by ${BY}`],
      ['sweep.resumed', `Resumed by ${BY}-again`],
      ['sweep.approved', `Approved by ${BY}`],
    ]
  )
})

test('a refused command leaves no line in the log', async () => {
  const sweep = await startSweep(db, { entity: ENTITY, category: 'economy', by: BY })
  await approveSweep(db, { sweepId: sweep.id, by: BY })
  await assert.rejects(approveSweep(db, { sweepId: sweep.id, by: BY }))
  const { log } = await sweepReport(db, sweep.id)
  assert.deepEqual(log.map((line) => line.action), ['sweep.started', 'sweep.approved'])
})

test('approving a Sweep sets the day its Entity and root were last swept, with no Edit', async () => {
  const lombardia = 'regione-lombardia'
  const covered = async () =>
    (
      await db.query(
        `SELECT c.swept_on = current_date AS swept_today, c.described_on FROM gov_coverage c
         JOIN gov_entities e ON e.id = c.entity_id JOIN tax_categories k ON k.id = c.category_id WHERE e.slug = $1 AND k.key = 'labour'`,
        [lombardia]
      )
    ).rows
  const sweep = await startSweep(db, { entity: lombardia, category: 'labour', by: BY })
  assert.deepEqual(await covered(), [])
  await approveSweep(db, { sweepId: sweep.id, by: BY })
  assert.deepEqual(await covered(), [{ swept_today: true, described_on: null }])

  // Swept before: the same row, with the new day.
  await db.query(`UPDATE gov_coverage SET swept_on = '2020-01-01' WHERE entity_id = $1 AND category_id = $2`, [sweep.entity.id, sweep.category.id])
  const again = await startSweep(db, { entity: lombardia, category: 'labour', by: BY })
  await approveSweep(db, { sweepId: again.id, by: BY })
  assert.deepEqual(await covered(), [{ swept_today: true, described_on: null }])
  const { rows } = await db.query(`SELECT id FROM research_edits WHERE sweep_id = ANY($1::uuid[])`, [[sweep.id, again.id]])
  assert.deepEqual(rows, [])
})

test('the coverage of an Entity lists its 14 root Categories with their last Sweep', async () => {
  const lombardia = 'regione-lombardia'
  const done = await startSweep(db, { entity: lombardia, category: 'finance', by: BY })
  await approveSweep(db, { sweepId: done.id, by: BY })
  const resumed = await startSweep(db, { entity: lombardia, category: 'finance', by: BY })
  const open = await startSweep(db, { entity: lombardia, category: 'health', by: BY })

  const coverage = await sweepCoverage(db, { entity: lombardia })
  assert.deepEqual(
    coverage.map((row) => row.category.key),
    [
      'government-and-administration',
      'finance',
      'public-safety-and-justice',
      'defence-and-foreign-affairs',
      'economy',
      'labour',
      'transport-and-infrastructure',
      'energy-and-utilities',
      'environment',
      'housing-and-urban-development',
      'health',
      'education',
      'social-protection',
      'culture-sport-and-leisure',
    ]
  )
  const byKey = Object.fromEntries(coverage.map((row) => [row.category.key, row]))
  assert.equal(byKey.finance.last_approved.id, done.id)
  assert.equal(byKey.finance.open_sweep.id, resumed.id)
  assert.equal(byKey.health.last_approved, null)
  assert.equal(byKey.health.open_sweep.id, open.id)
  assert.equal(byKey.education.last_approved, null)
  assert.equal(byKey.education.open_sweep, null)
})

test('the app reads and writes none of the Inventory\'s tables', async () => {
  const sweep = await startSweep(db, { entity: ENTITY, category: 'finance', by: BY })
  const tables = (
    await db.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND (tablename LIKE 'inventory\\_%' OR tablename = 'research_edits') ORDER BY 1`)
  ).rows.map((r) => r.tablename)
  assert.equal(tables.length, 8)
  for (const role of ['anon', 'authenticated']) {
    await db.query('BEGIN')
    try {
      await db.query(`SET LOCAL ROLE ${role}`)
      for (const table of tables) {
        const { rows } = await db.query(`SELECT * FROM ${table}`)
        assert.deepEqual(rows, [], `${role} reads ${table}`)
      }
      await assert.rejects(
        db.query(`UPDATE inventory_sweeps SET approved_by = 'app' WHERE id = $1 RETURNING id`, [sweep.id]).then(({ rows }) => {
          if (rows.length === 0) throw new Error('row-level security hid the row')
        }),
        `${role} writes inventory_sweeps`
      )
    } finally {
      await db.query('ROLLBACK')
    }
  }
})
