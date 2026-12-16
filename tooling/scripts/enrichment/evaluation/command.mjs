/**
 * `pnpm evaluation enrichment <entity> <root>`: score what Enrichment read
 * against a gold file (score.mjs). The Inventory's evaluation command line
 * (../../inventory/evaluation/cli.mjs) dispatches here; the client it passes
 * reads only.
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { score, NOT_STATED } from './score.mjs'

const goldPath = (entity, root) => fileURLToPath(new URL(`./gold/${entity}--${root}.json`, import.meta.url))

/**
 * What Enrichment read for the Entity's Provisions and Initiatives under the
 * root: for each record, per field, the outcome of its latest Gap (latest
 * Pass): its value when proposed or confirmed; "not stated" when not
 * applicable (the field states nothing for the record); else null (not
 * found, waiting, still open). Targets as [{ provision: <slug>, effect }],
 * without their quotes. A field with no Gap is left out. The only place that
 * knows where Enrichment's readings are stored.
 * @returns {{ kind, title, fields: { [field]: value } }[]}
 */
export async function loadReadings(client, entity, root) {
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
            (SELECT coalesce(jsonb_object_agg(g.field, CASE WHEN g.outcome = 'not-applicable' THEN to_jsonb($3::text)
                                                             WHEN g.outcome NOT IN ('proposed', 'confirmed') OR g.outcome IS NULL THEN 'null'::jsonb
                                                             WHEN g.field = 'targets' THEN (
                                                               SELECT jsonb_agg(jsonb_build_object('provision', p.slug, 'effect', t ->> 'effect'))
                                                               FROM jsonb_array_elements(g.value) t JOIN gov_provisions p ON p.id = (t ->> 'provision_id')::uuid)
                                                             ELSE g.value END), '{}')
               FROM (SELECT DISTINCT ON (g.field) g.field, g.outcome, g.value
                       FROM enrichment_gaps g JOIN enrichment_passes p ON p.id = g.pass_id
                      WHERE g.record_table = r.record_table AND g.record_id = r.id
                      ORDER BY g.field, p.created_at DESC) g) AS fields
       FROM records r`,
    [entity, root, NOT_STATED]
  )
  return rows
}

const shown = (v) => (v === NOT_STATED ? v : JSON.stringify(v))

function print(result) {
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

/**
 * Score and print. @param {{ gold?: string }} [options]  gold: a gold file
 * other than gold/<entity>--<root>.json.
 */
export async function enrichmentCommand(client, entity, root, { gold } = {}) {
  print(score(JSON.parse(readFileSync(gold ?? goldPath(entity, root), 'utf8')), await loadReadings(client, entity, root)))
}
