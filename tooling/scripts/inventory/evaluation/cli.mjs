#!/usr/bin/env node
/**
 * Command line for the Inventory's evaluation: `pnpm evaluation <command>`.
 * Reads only: every query runs in a read-only transaction.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
// The old pipeline's target. Same interface as the Inventory's own
// (tooling/scripts/research/target.mjs): switch to it when the old pipeline goes (#45).
import { resolveTarget, describeTarget, connect } from '../../gov-pipeline/target.mjs'
import { score } from './score.mjs'

const HELP = `pnpm evaluation <command> [--prod]

  export-gold <entity slug> <root Category key>
      Write gold/<entity>--<root>.json from the old pipeline's Candidates
      (gov_pipeline_candidates), rejected and unresolved ones included. Run
      with --prod: prod holds the only reviewed ones. The Category is the
      Provision's when it has one, else empty for the maintainer to fill.

  score <entity slug> <root Category key>
      Print the five lists (missing, extra, split, merged, wrong kind) for the
      Candidates of the database against gold/<entity>--<root>.json.

  --prod   Read production (.env.prod) instead of the local database.`

const goldPath = (entity, root) =>
  fileURLToPath(new URL(`./gold/${entity}--${root}.json`, import.meta.url))

// Old Verdicts in the new words: GLOSSARY.md, "Verdict". unresolved was never
// a Verdict: those entries are left for the maintainer to settle.
const VERDICTS = {
  new: (kind) => kind,
  'same-as-existing': (kind) => kind,
  'not-a-provision': () => 'neither',
  'not-an-initiative': () => 'neither',
  'other-entity': () => 'other-entity',
  unresolved: () => null,
}

async function exportGold(client, entity, root) {
  const { rows } = await client.query(
    `SELECT c.key, c.title, c.names, c.kind, c.verdict, c.reason, c.notes, cat.key AS category
       FROM gov_pipeline_candidates c
       JOIN gov_entities e ON e.id = c.entity_id
       LEFT JOIN gov_provisions p ON p.id = c.provision_id
       LEFT JOIN tax_categories cat ON cat.id = p.category_id
      WHERE e.slug = $1
      ORDER BY c.kind, c.key`,
    [entity]
  )
  if (rows.length === 0) throw new Error(`No old Candidates for Entity ${entity}`)
  const gold = {
    entity,
    rootCategory: root,
    note: 'Draft exported from the old pipeline (gov_pipeline_candidates). verdict null: unresolved there, to settle. category null: unknown, to fill.',
    entries: rows.map((row) => ({
      key: row.key,
      title: row.title,
      names: row.names,
      kind: row.kind,
      verdict: VERDICTS[row.verdict](row.kind),
      category: row.category,
      reason: row.reason,
      notes: row.notes,
    })),
  }
  const path = goldPath(entity, root)
  writeFileSync(path, JSON.stringify(gold, null, 2) + '\n')
  console.log(`${gold.entries.length} gold entries written to ${path}`)
}

/**
 * The Candidates to score: the Inventory's, of one Entity, with their
 * Category by key. The only place that knows where Candidates are stored.
 */
async function loadCandidates(client, entity) {
  const { rows } = await client.query(
    `SELECT c.key, c.title, c.names, cat.key AS category, c.verdict
       FROM inventory_candidates c
       JOIN gov_entities e ON e.id = c.entity_id
       JOIN tax_categories cat ON cat.id = c.category_id
      WHERE e.slug = $1`,
    [entity]
  )
  return rows
}

/** The keys of the root Category and of every Category beneath it. */
async function loadCategoriesUnder(client, root) {
  const { rows } = await client.query(
    `WITH RECURSIVE under AS (
       SELECT id, key FROM tax_categories WHERE key = $1 AND parent_id IS NULL
       UNION ALL
       SELECT c.id, c.key FROM tax_categories c JOIN under u ON c.parent_id = u.id
     )
     SELECT key FROM under`,
    [root]
  )
  if (rows.length === 0) throw new Error(`${root} is not a root Category`)
  return new Set(rows.map((row) => row.key))
}

const label = (thing) => `${thing.key} (${thing.title}) [${thing.verdict ?? 'open'}]`

function print(result) {
  const sections = [
    ['Missing', result.missing.map(label)],
    ['Extra', result.extra.map(label)],
    ['Split in two', result.split.map(({ gold, candidates }) => `${label(gold)} <- ${candidates.map(label).join(', ')}`)],
    ['Merged wrongly', result.merged.map(({ candidate, gold }) => `${label(candidate)} <- ${gold.map(label).join(', ')}`)],
    ['Wrong kind', result.wrongKind.map(({ gold, candidate }) => `${label(gold)} <- ${label(candidate)}`)],
  ]
  for (const [title, lines] of sections) {
    console.log(`\n${title} (${lines.length})`)
    for (const line of lines) console.log(`  ${line}`)
  }
}

async function scoreCommand(client, entity, root) {
  const gold = JSON.parse(readFileSync(goldPath(entity, root), 'utf8'))
  const candidates = await loadCandidates(client, entity)
  const under = await loadCategoriesUnder(client, root)
  print(score(gold, candidates, under))
}

const COMMANDS = { 'export-gold': exportGold, score: scoreCommand }

const { values, positionals } = parseArgs({
  options: { prod: { type: 'boolean', default: false }, help: { type: 'boolean', default: false } },
  allowPositionals: true,
})
const [command, entity, root] = positionals
if (values.help || !COMMANDS[command] || !entity || !root) {
  console.log(HELP)
  process.exit(values.help ? 0 : 1)
}
const target = resolveTarget({ prod: values.prod })
console.error(describeTarget(target))
const client = await connect(target)
try {
  await client.query('BEGIN READ ONLY')
  await COMMANDS[command](client, entity, root)
} finally {
  await client.query('ROLLBACK')
  await client.end()
}
