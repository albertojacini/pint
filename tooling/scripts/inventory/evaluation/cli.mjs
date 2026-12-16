#!/usr/bin/env node
/**
 * Command line for the evaluations of both pipelines: `pnpm evaluation
 * <command>`. score: the Inventory's Resolution; enrichment: Enrichment's
 * read fields (../../enrichment/evaluation/score.mjs). Reads only: every
 * query runs in a read-only transaction.
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { resolveTarget, describeTarget, connect } from '../../db/target.mjs'
import { score } from './score.mjs'
import { score as scoreEnrichment, NOT_STATED } from '../../enrichment/evaluation/score.mjs'

const HELP = `pnpm evaluation <command> [--prod] [--gold <file>]

  score <entity slug> <root Category key>
      Print the five lists (missing, extra, split, merged, wrong kind) for the
      Candidates of the database against gold/<entity>--<root>.json.

  enrichment <entity slug> <root Category key>
      Score what Enrichment read (each record's latest Gap per read field)
      against tooling/scripts/enrichment/evaluation/gold/<entity>--<root>.json:
      per field, found / right / wrong / not found, and the records behind them.

  --gold   Read this gold file instead.
  --prod   Read production (.env.prod) instead of the local database.`

const goldPath = (entity, root) =>
  fileURLToPath(new URL(`./gold/${entity}--${root}.json`, import.meta.url))

const enrichmentGoldPath = (entity, root) =>
  fileURLToPath(new URL(`../../enrichment/evaluation/gold/${entity}--${root}.json`, import.meta.url))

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
  const gold = JSON.parse(readFileSync(values.gold ?? goldPath(entity, root), 'utf8'))
  const candidates = await loadCandidates(client, entity)
  const under = await loadCategoriesUnder(client, root)
  print(score(gold, candidates, under))
}

/**
 * What Enrichment read for the Entity's Provisions and Initiatives under the
 * root: for each record, the outcome of its latest Gap (latest Pass) per field,
 * its value when proposed or confirmed, else null; targets as
 * [{ provision: <slug>, effect }], without their quotes. A field with no Gap
 * is left out. The only place that knows where Enrichment's readings are stored.
 */
async function loadReadings(client, entity, root) {
  const { rows } = await client.query(
    `WITH RECURSIVE under AS (
       SELECT id FROM tax_categories WHERE key = $2 AND parent_id IS NULL
       UNION ALL
       SELECT c.id FROM tax_categories c JOIN under u ON c.parent_id = u.id
     ),
     records AS (
       SELECT 'provision' AS kind, 'gov_provisions' AS record_table, r.id, r.title FROM gov_provisions r
        JOIN gov_entities e ON e.id = r.entity_id WHERE e.slug = $1 AND r.category_id IN (SELECT id FROM under)
       UNION ALL
       SELECT 'initiative', 'gov_initiatives', r.id, r.title FROM gov_initiatives r
        JOIN gov_entities e ON e.id = r.entity_id WHERE e.slug = $1 AND r.category_id IN (SELECT id FROM under)
     )
     SELECT r.kind, r.title,
            (SELECT coalesce(jsonb_object_agg(g.field, CASE WHEN g.outcome NOT IN ('proposed', 'confirmed') THEN 'null'::jsonb
                                                             WHEN g.field = 'targets' THEN (
                                                               SELECT jsonb_agg(jsonb_build_object('provision', p.slug, 'effect', t ->> 'effect'))
                                                               FROM jsonb_array_elements(g.value) t JOIN gov_provisions p ON p.id = (t ->> 'provision_id')::uuid)
                                                             ELSE g.value END), '{}')
               FROM (SELECT DISTINCT ON (g.field) g.field, g.outcome, g.value
                       FROM enrichment_gaps g JOIN enrichment_passes p ON p.id = g.pass_id
                      WHERE g.record_table = r.record_table AND g.record_id = r.id
                      ORDER BY g.field, p.created_at DESC) g) AS fields
       FROM records r`,
    [entity, root]
  )
  return rows
}

const shown = (v) => (v === NOT_STATED ? v : JSON.stringify(v))

function printEnrichment(result) {
  for (const f of result.fields) {
    console.log(
      `\n${f.record} ${f.field}: found ${f.found}, right ${f.right}, wrong ${f.wrong.length}, not found ${f.notFound.length}` +
        (f.unread.length ? `, unread ${f.unread.length}` : '')
    )
    for (const w of f.wrong) console.log(`  wrong      ${w.title}: ${shown(w.value)}, gold ${shown(w.gold)}`)
    for (const m of f.notFound) console.log(`  not found  ${m.title}: gold ${shown(m.gold)}`)
    for (const u of f.unread) console.log(`  unread     ${u.title}: gold ${shown(u.gold)}`)
  }
  console.log(`\nGold records with no record (${result.unmatched.length})`)
  for (const g of result.unmatched) console.log(`  ${g.kind} ${g.title}`)
}

async function enrichmentCommand(client, entity, root) {
  const gold = JSON.parse(readFileSync(values.gold ?? enrichmentGoldPath(entity, root), 'utf8'))
  printEnrichment(scoreEnrichment(gold, await loadReadings(client, entity, root)))
}

const COMMANDS = { score: scoreCommand, enrichment: enrichmentCommand }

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
