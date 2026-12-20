#!/usr/bin/env node
/**
 * Command line for the evaluations of both pipelines: `pnpm evaluation
 * <command>`. score: the Inventory's Resolution; enrichment: Enrichment's
 * read fields, dispatched to ../../enrichment/evaluation/command.mjs. Reads
 * only: every query runs in a read-only transaction.
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { resolveTarget, describeTarget, connect } from '../../db/target.mjs'
import { score } from './score.mjs'
import { enrichmentCommand } from '../../enrichment/evaluation/command.mjs'

const HELP = `pnpm evaluation <command> [--prod] [--gold <file>]

  score <entity slug> <root Category key>
      Print the six lists (missing, extra, split, merged, wrong kind, wrong
      parent) for the
      Candidates of the database against gold/<entity>--<root>.json.

  enrichment <entity slug> <root Category key>
      Score what Enrichment read (each record's latest Gap per read field)
      against tooling/scripts/enrichment/evaluation/gold/<entity>--<root>.json:
      per field, found / right / wrong / not found, and the records behind them.
      A Gap not applicable reads as "not stated".

  --gold   Read this gold file instead.
  --prod   Read production (.env.prod) instead of the local database.`

const goldPath = (entity, root) =>
  fileURLToPath(new URL(`./gold/${entity}--${root}.json`, import.meta.url))

/**
 * The Candidates to score: the Inventory's, of one Entity, with their
 * Category by key. The only place that knows where Candidates are stored.
 */
async function loadCandidates(client, entity) {
  const { rows } = await client.query(
    `SELECT c.key, c.title, c.names, cat.key AS category, c.verdict, c.parent_key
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
    ['Wrong parent', result.wrongParent.map(({ candidate, expected, got }) => `${label(candidate)}: under ${got ?? 'nothing'}, should be under ${expected ?? 'nothing'}`)],
  ]
  for (const [title, lines] of sections) {
    console.log(`\n${title} (${lines.length})`)
    for (const line of lines) console.log(`  ${line}`)
  }
}

async function scoreCommand(client, entity, root) {
  const gold = JSON.parse(readFileSync(values.gold ?? goldPath(entity, root), 'utf8'))
  const candidates = await loadCandidates(client, entity)
  const under = await loadCategoriesUnder(client, root)
  print(score(gold, candidates, under))
}

const COMMANDS = { score: scoreCommand, enrichment: (client, entity, root) => enrichmentCommand(client, entity, root, { gold: values.gold }) }

const { values, positionals } = parseArgs({
  options: { prod: { type: 'boolean', default: false }, help: { type: 'boolean', default: false }, gold: { type: 'string' } },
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
