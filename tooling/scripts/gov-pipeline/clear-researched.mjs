#!/usr/bin/env node
/**
 * One-off: delete the researched data that predates the pipeline, so that
 * Provisions can be loaded again through Edits (issue #20).
 *
 *   node tooling/scripts/gov-pipeline/clear-researched.mjs [--prod] [--commit --icons-out <file>]
 *
 * Without --commit it is a dry run: everything is deleted inside a transaction,
 * the row counts are printed, and the transaction is undone.
 *
 * What goes, for every Entity:
 * - Provisions, with their type links and artifact links;
 * - Initiatives, with their links to Provisions;
 * - Changes and Events;
 * - Artifacts, with their links to Documents;
 * - Posts about a Provision, with their comments and votes;
 * - tags put on a Provision, Initiative or Event.
 *
 * What stays: Entities, Administrations, Members, People, Categories, Tags,
 * Provision Types, the policy framework, Documents and Publishers, the Voter
 * Budget (its items belong to an Entity, not to a Provision), Posts about an
 * Entity or an Idea, user accounts, and the pipeline tables.
 *
 * Two guards:
 * - a table outside the list below that loses or gains a row stops the run and
 *   nothing is deleted;
 * - --commit needs --icons-out: the slug, title and avatar_url of every
 *   Provision with an icon are written there first, because the image files
 *   stay in the storage bucket and only these rows say which is which (issue #25).
 *
 * This is the one place besides `edits apply` that writes gov_provisions.
 * Delete this file once it has run on prod.
 */

import { parseArgs } from 'node:util'
import { writeFileSync } from 'node:fs'
import { resolveTarget, describeTarget, connect } from './target.mjs'
import { inTransaction, dryRun } from './pipeline.mjs'

// The deletes, in order. Tables under `cascades` are emptied by the foreign
// keys of the delete above them.
const DELETES = [
  {
    table: 'disc_votes',
    sql: `DELETE FROM disc_votes v
          WHERE (v.target_type = 'post' AND v.target_id IN (SELECT id FROM disc_posts WHERE target_type = 'provision'))
             OR (v.target_type = 'comment' AND v.target_id IN (
                  SELECT c.id FROM disc_comments c JOIN disc_posts p ON p.id = c.post_id WHERE p.target_type = 'provision'))`,
  },
  {
    table: 'disc_posts',
    sql: `DELETE FROM disc_posts WHERE target_type = 'provision'`,
    cascades: ['disc_comments', 'disc_proposal_votes'],
  },
  {
    table: 'tax_taggables',
    sql: `DELETE FROM tax_taggables WHERE taggable_type IN ('provision', 'initiative', 'event')`,
  },
  { table: 'gov_changes', sql: `DELETE FROM gov_changes` },
  { table: 'eve_events', sql: `DELETE FROM eve_events` },
  {
    table: 'kno_artifacts',
    sql: `DELETE FROM kno_artifacts`,
    cascades: ['kno_artifact_sources', 'gov_provision_artifacts'],
  },
  {
    table: 'gov_initiatives',
    sql: `DELETE FROM gov_initiatives`,
    cascades: ['gov_initiative_provisions'],
  },
  {
    table: 'gov_provisions',
    sql: `DELETE FROM gov_provisions`,
    cascades: ['gov_provision_type_assocs'],
  },
]

const MAY_CHANGE = new Set(DELETES.flatMap((d) => [d.table, ...(d.cascades ?? [])]))

async function countAll(db) {
  const { rows } = await db.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`)
  const counts = {}
  for (const { tablename } of rows) {
    counts[tablename] = (await db.query(`SELECT count(*)::int AS n FROM public."${tablename}"`)).rows[0].n
  }
  return counts
}

async function clear(db) {
  const before = await countAll(db)
  for (const { sql } of DELETES) await db.query(sql)
  const after = await countAll(db)

  const touched = Object.keys(before).filter((t) => before[t] !== after[t])
  const unexpected = touched.filter((t) => !MAY_CHANGE.has(t))
  if (unexpected.length) {
    throw new Error(`Tables changed that must be kept: ${unexpected.map((t) => `${t} ${before[t]} -> ${after[t]}`).join(', ')}`)
  }
  return { before, after }
}

const { values } = parseArgs({
  options: {
    prod: { type: 'boolean', default: false },
    commit: { type: 'boolean', default: false },
    'icons-out': { type: 'string' },
  },
})
if (values.commit && !values['icons-out']) throw new Error('--commit needs --icons-out <file>')

const target = resolveTarget({ prod: values.prod })
console.error(describeTarget(target))
const db = await connect(target)

const icons = (
  await db.query(
    `SELECT e.name AS entity, p.slug, p.title, p.avatar_url
     FROM gov_provisions p JOIN gov_entities e ON e.id = p.entity_id
     WHERE p.avatar_url IS NOT NULL ORDER BY 1, 2`,
  )
).rows
if (values['icons-out']) {
  writeFileSync(values['icons-out'], JSON.stringify(icons, null, 2) + '\n')
  console.error(`${icons.length} icon paths saved to ${values['icons-out']}`)
} else {
  console.error(`${icons.length} Provisions have an icon (not saved: no --icons-out)`)
}

const { before, after } = await (values.commit ? inTransaction : dryRun)(db, () => clear(db))
await db.end()

const width = Math.max(...Object.keys(before).map((t) => t.length))
for (const table of Object.keys(before)) {
  const mark = before[table] === after[table] ? ' ' : '*'
  console.log(`${mark} ${table.padEnd(width)} ${String(before[table]).padStart(7)} -> ${String(after[table]).padStart(7)}`)
}
console.error(values.commit ? 'Committed.' : 'Dry run: nothing was deleted. Pass --commit --icons-out <file> to delete.')
