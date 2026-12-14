/**
 * The command line, run as a subprocess the way `pnpm gov-pipeline` runs it.
 * Needs the local database, freshly seeded (`pnpm db:reset`).
 */

import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { resolveTarget, describeTarget, connect } from './target.mjs'

const CLI = fileURLToPath(new URL('./cli.mjs', import.meta.url))
const TAG = `c${randomUUID().slice(0, 8)}`
const BY = `test:${TAG}`

const cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })
// Runs a command and returns what it printed on stdout, parsed.
const json = (...args) => {
  const result = cli(...args)
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}

after(async () => {
  const db = await connect(resolveTarget({ prod: false }))
  // finally: an open connection would keep the test process alive.
  try {
    await db.query(`DELETE FROM gov_provisions WHERE slug LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM gov_initiatives WHERE slug LIKE $1`, [`${TAG}-%`])
    await db.query(`DELETE FROM gov_pipeline_runs WHERE run_by = $1`, [BY])
    await db.query(`DELETE FROM gov_pipeline_candidates WHERE key LIKE $1`, [`${TAG}-%`])
  } finally {
    await db.end()
  }
})

test('--help describes every command without touching a database', () => {
  const result = cli('--help', '--prod')
  assert.equal(result.status, 0)
  assert.equal(result.stderr, '')
  for (const command of [
    'run start',
    'candidates record',
    'candidates find',
    'candidates check',
    'mentions record',
    'edits propose',
    'edits pending',
    'edits approve',
    'edits reject',
    'edits apply',
    'provisions find',
    'initiatives find',
    'administrations find',
    'categories find',
    'categories sync',
  ]) {
    assert.match(result.stdout, new RegExp(`^  ${command} `, 'm'))
  }
})

test('an unknown command prints the help and fails', () => {
  const result = cli('edits', 'explode')
  assert.equal(result.status, 1)
  assert.match(result.stdout, /pnpm gov-pipeline <command>/)
})

test('a Provision goes from Candidate to product row through the commands', () => {
  const key = `${TAG}-zone-30`
  const started = cli('run', 'start', '--entity', 'Comune di Milano', '--request', 'vet', '--scope', 'Zone 30', '--by', BY)
  assert.equal(started.stderr.trim(), describeTarget(resolveTarget({ prod: false })))
  assert.match(started.stderr, /^Target: LOCAL /)
  const run = JSON.parse(started.stdout)
  assert.equal(run.request, 'vet')
  assert.equal(run.run_by, BY)

  const [candidate] = json(
    'candidates', 'record', '--run', run.id, '--json',
    JSON.stringify([
      {
        key,
        title: 'Zone 30',
        verdict: 'new',
        tagline: 'Strade a 30 km/h',
        status: 'active',
        external_ids: { wikidata: `Q${TAG}` },
        mentions: [{ wording: 'Zone 30', url: 'https://example.org/zone-30' }],
      },
    ])
  )
  const found = json('candidates', 'find', '--entity', 'Comune di Milano', '--external-id', `wikidata=Q${TAG}`)
  assert.deepEqual(found.map((c) => [c.key, c.mentions.length]), [[key, 1]])

  // JSON input on stdin when neither --json nor --file is given.
  const proposed = spawnSync(process.execPath, [CLI, 'edits', 'propose', '--run', run.id], {
    encoding: 'utf8',
    input: JSON.stringify([{ operation: 'create', candidate_id: candidate.id, class: 'identity', confidence: 0.8 }]),
  })
  assert.equal(proposed.status, 0, proposed.stderr)

  const pending = json('edits', 'pending', '--run', run.id)
  assert.deepEqual(pending.map((e) => [e.candidate.key, e.payload.slug, e.confidence]), [[key, key, 0.8]])

  const approved = json('edits', 'approve', pending[0].id, '--by', BY)
  assert.deepEqual(approved.map((e) => [e.state, e.decided_by]), [['approved', BY]])

  // Applying takes a scope: with none, nothing is written.
  const unscoped = cli('edits', 'apply')
  assert.notEqual(unscoped.status, 0)
  assert.match(unscoped.stderr, /applyEdits needs ids, runId or entity/)
  assert.deepEqual(json('candidates', 'find', '--entity', 'Comune di Milano', '--key', key)[0].provision_id, null)

  const [applied] = json('edits', 'apply', '--run', run.id)
  assert.equal(applied.state, 'applied')
  const [linked] = json('candidates', 'find', '--entity', 'Comune di Milano', '--key', key)
  assert.equal(linked.provision_id, applied.target_id)
  assert.deepEqual(json('edits', 'pending', '--run', run.id), [])
})

test('categories sync says what it would change and writes nothing without --commit', () => {
  const result = json('categories', 'sync')
  assert.equal(result.committed, false)
  assert.deepEqual([result.created, result.changed, result.deleted], [[], [], []])
  assert.ok(result.unchanged > 0)
})

test('a refused Edit fails the command and says why', () => {
  const run = json('run', 'start', '--entity', 'Comune di Milano', '--request', 'vet', '--by', BY)
  const result = cli(
    'edits', 'propose', '--run', run.id, '--json',
    JSON.stringify([{ operation: 'create', class: 'identity', confidence: 1, payload: { title: 'X', colour: 'red' } }])
  )
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /Unknown column "colour" on gov_provisions/)
})

test('an accepted Provision is listed for enrichment, and enriched, through the commands', () => {
  const key = `${TAG}-ztl`
  const run = json('run', 'start', '--entity', 'Comune di Milano', '--request', 'enrich', '--by', BY)
  const [candidate] = json(
    'candidates', 'record', '--run', run.id, '--json',
    JSON.stringify([
      {
        key,
        title: 'Zone a traffico limitato',
        verdict: 'new',
        status: 'active',
        mentions: [{ wording: 'ZTL', url: 'https://example.org/ztl' }],
      },
    ])
  )
  json('edits', 'propose', '--run', run.id, '--json',
    JSON.stringify([{ operation: 'create', candidate_id: candidate.id, class: 'identity', confidence: 1 }]))
  json('edits', 'approve', '--run', run.id, '--by', BY)
  const [created] = json('edits', 'apply', '--run', run.id)

  const listed = json('provisions', 'find', '--entity', 'Comune di Milano', '--lacking', 'category_id,description', '--category', 'Traffic Management')
  const mine = listed.find((p) => p.slug === key)
  assert.equal(mine.id, created.target_id)
  assert.deepEqual(mine.lacking, ['starts_on', 'category_id', 'description'])
  assert.deepEqual(mine.candidates[0].mentions.map((m) => m.url), ['https://example.org/ztl'])

  const [category] = json('categories', 'find', '--text', 'traffic management')
  assert.equal(category.path, 'Transport and Infrastructure > Traffic Management')

  const [edit] = json('edits', 'propose', '--run', run.id, '--json',
    JSON.stringify([
      {
        operation: 'update',
        target_id: mine.id,
        class: 'enrichment',
        confidence: 0.7,
        payload: { category_id: category.id, description: 'Aree con accesso limitato.' },
        sources: { category_id: ['https://example.org/ztl'], description: ['https://example.org/ztl'] },
      },
    ]))
  assert.deepEqual(edit.sources.description, ['https://example.org/ztl'])
  json('edits', 'approve', edit.id, '--by', BY)
  json('edits', 'apply', edit.id)

  const [enriched] = json('provisions', 'find', '--entity', 'Comune di Milano', '--key', key)
  assert.deepEqual(
    [enriched.category, enriched.description, enriched.lacking],
    [category.path, 'Aree con accesso limitato.', ['starts_on']]
  )
})

test('an Initiative goes from Candidate to product row, and is listed for enrichment, through the commands', () => {
  const entity = ['--entity', 'Comune di Milano']
  const key = `${TAG}-prolungamento-m1`
  const run = json('run', 'start', ...entity, '--request', 'vet', '--scope', 'Prolungamento M1', '--by', BY)
  const [candidate] = json(
    'candidates', 'record', '--run', run.id, '--json',
    JSON.stringify([
      {
        kind: 'initiative',
        key,
        title: 'Prolungamento M1 a Baggio',
        verdict: 'new',
        reason: 'In the programme of works',
        tagline: 'Tre nuove stazioni a ovest di Bisceglie',
        status: 'planned',
      },
    ])
  )
  assert.deepEqual(json('candidates', 'find', ...entity, '--kind', 'initiative', '--key', key).map((c) => c.id), [candidate.id])

  json('edits', 'propose', '--run', run.id, '--json',
    JSON.stringify([{ operation: 'create', candidate_id: candidate.id, class: 'identity', confidence: 0.9 }]))
  json('edits', 'approve', '--run', run.id, '--by', BY)
  const [applied] = json('edits', 'apply', '--run', run.id)
  assert.equal(applied.target_table, 'gov_initiatives')

  const [listed] = json('initiatives', 'find', ...entity, '--key', key, '--lacking', 'target_on,targets')
  assert.equal(listed.id, applied.target_id)
  assert.deepEqual(listed.lacking, ['administration_id', 'target_on', 'planned_cost', 'description', 'targets'])

  const [inOffice] = json('administrations', 'find', ...entity, '--on', '2022-03-01')
  assert.equal(inOffice.name, 'Milan City Council 2021-2026')
})
