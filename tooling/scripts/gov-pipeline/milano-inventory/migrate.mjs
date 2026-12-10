#!/usr/bin/env node
/**
 * One-off: carry the Milano Inventory file (./inventory.mjs) into the pipeline
 * tables, as it stands. Nothing is re-vetted.
 *
 * "Inventory", "entry" and "Lead" are the file's own words, used here only for
 * its contents: an entry is a Candidate of kind provision, a Lead (its
 * `initiativeLeads`) an effort noted in passing. The pipeline's words are in
 * GLOSSARY.md, "Pipeline".
 *
 *   node tooling/scripts/gov-pipeline/milano-inventory/migrate.mjs [--prod] [--by <name>]
 *
 * In one Run of request `migration` it writes:
 * - one Candidate per entry, with its key, title, names, verdict, reason,
 *   tagline, status, external ids and parent;
 * - one Mention per source of the entry. The file kept which sources named an
 *   entry but not their wording, so the wording is the entry's title and the
 *   URL is the source's. A source without a URL goes in the notes;
 * - one create Edit per accepted entry (new or same-as-existing), already
 *   approved. `pnpm gov-pipeline edits apply --run <id>` then writes the
 *   Provisions. An accepted entry whose Provision is already there (same
 *   Entity, slug = key) is linked to it and gets no Edit;
 * - each Lead as an unresolved Candidate of kind initiative, with `touches`,
 *   `groupingOpen` and its note in the notes. They wait for the Initiatives
 *   inventory (issue #22).
 *
 * It is one transaction: if it stops part-way nothing is written, so there is
 * never a Candidate without its Edit or an Edit left pending. Running it again
 * changes nothing: a key already stored is left alone, so verdicts decided
 * after the migration are not overwritten.
 *
 * Delete this directory once the migration has run on prod (issue #20).
 */

import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { resolveTarget, describeTarget, connect } from '../target.mjs'
import {
  ACCEPTED_VERDICTS,
  inTransaction,
  findEntity,
  startRun,
  recordCandidates,
  findCandidates,
  proposeEdits,
  decideEdits,
} from '../pipeline.mjs'

// The file's sources were "collected 2026-12-07 and 2026-12-08".
const SEEN_ON = '2026-12-08'
const LEAD_REASON = 'A Lead of the Milano Inventory: an effort met while inventorying Provisions, not vetted.'

const slugOf = (text) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

/**
 * The Inventory as records for recordCandidates, entries first, then Leads.
 * @param {{ candidates: Array, initiativeLeads: Array, sources: Record<string, { name: string, url: string|null, verified: string }> }} inventory
 */
export function inventoryRecords({ candidates, initiativeLeads, sources }) {
  // What the file knows of where a thing was seen: Mentions for the sources
  // with a URL, a line of notes for the others.
  const seen = (title, codes) => {
    const cited = codes.map((code) => sources[code])
    const unlinked = cited.filter((s) => !s.url)
    return {
      mentions: cited
        .filter((s) => s.url)
        .map((s) => ({
          wording: title,
          url: s.url,
          seen_on: SEEN_ON,
          context: `Source "${s.name}" (${s.verified}); the Inventory file kept no exact wording.`,
        })),
      note: unlinked.length
        ? `Also seen in sources with no URL recorded: ${unlinked.map((s) => `${s.name} (${s.verified})`).join('; ')}`
        : undefined,
    }
  }
  const notes = (...lines) => lines.filter(Boolean).join('\n') || undefined

  return [
    ...candidates.map((c) => {
      const { mentions, note } = seen(c.title, c.sources)
      return {
        kind: 'provision',
        key: c.key,
        title: c.title,
        names: c.names,
        verdict: c.resolution,
        reason: c.reason,
        tagline: c.tagline,
        status: c.status,
        external_ids: c.externalIds,
        parent_key: c.parent,
        notes: notes(note),
        mentions,
      }
    }),
    ...initiativeLeads.map((l) => {
      const { mentions, note } = seen(l.title, l.sources)
      return {
        kind: 'initiative',
        key: slugOf(l.title),
        title: l.title,
        verdict: 'unresolved',
        reason: LEAD_REASON,
        notes: notes(
          l.touches && `touches: ${l.touches}`,
          l.groupingOpen && 'groupingOpen: true',
          l.note,
          note
        ),
        mentions,
      }
    }),
  ]
}

/**
 * Write the Inventory to the pipeline tables. See the top of the file.
 * @param {{ by: string }} options  who runs it, stored on the Run and the Edits.
 * @returns {Promise<{ run: object|null, candidates: number, mentions: number, edits: number }>}
 *   what was written; `run` is null when there was nothing to write.
 */
export const migrateInventory = (db, inventory, options) =>
  inTransaction(db, () => migrate(db, inventory, options))

async function migrate(db, inventory, { by }) {
  const entity = await findEntity(db, inventory.entity)
  const records = inventoryRecords(inventory)
  const id = (c) => `${c.kind}/${c.key}`

  let run = null
  const theRun = async () =>
    (run ??= await startRun(db, {
      entity: entity.id,
      request: 'migration',
      scope: 'Milano Inventory file (tooling/scripts/gov-pipeline/milano-inventory/inventory.mjs)',
      runBy: by,
    }))

  // Candidates: only the keys not stored yet.
  const known = new Set((await findCandidates(db, { entity: entity.id })).map(id))
  const missing = records.filter((r) => !known.has(id(r)))
  if (missing.length) {
    const { rows } = await db.query(`SELECT id, slug FROM gov_provisions WHERE entity_id = $1`, [entity.id])
    const provisionBySlug = new Map(rows.map((p) => [p.slug, p.id]))
    await recordCandidates(db, {
      runId: (await theRun()).id,
      candidates: missing.map((r) => ({
        ...r,
        provision_id:
          r.kind === 'provision' && ACCEPTED_VERDICTS.includes(r.verdict) ? provisionBySlug.get(r.key) : undefined,
      })),
    })
  }

  // Edits: the file's accepted entries that have no Provision and no create Edit.
  const { rows: toCreate } = await db.query(
    `SELECT c.id FROM gov_pipeline_candidates c
     WHERE c.entity_id = $1 AND c.kind = 'provision' AND c.key = ANY($2)
       AND c.verdict = ANY($3) AND c.provision_id IS NULL
       AND NOT EXISTS (
         SELECT 1 FROM gov_pipeline_edits e WHERE e.candidate_id = c.id AND e.operation = 'create'
       )
     ORDER BY c.key`,
    [entity.id, records.filter((r) => r.kind === 'provision').map((r) => r.key), ACCEPTED_VERDICTS]
  )
  if (toCreate.length) {
    const edits = await proposeEdits(db, {
      runId: (await theRun()).id,
      edits: toCreate.map((c) => ({ operation: 'create', candidate_id: c.id, class: 'identity', confidence: 1 })),
    })
    await decideEdits(db, { ids: edits.map((e) => e.id), decision: 'approve', by })
  }

  // Counted in the table: two sources of one entry that share a URL are one Mention.
  const mentions = run
    ? (await db.query(`SELECT count(*)::int AS n FROM gov_pipeline_mentions WHERE run_id = $1`, [run.id])).rows[0].n
    : 0
  return { run, candidates: missing.length, mentions, edits: toCreate.length }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { prod: { type: 'boolean', default: false }, by: { type: 'string' } } })
  const target = resolveTarget({ prod: values.prod })
  console.error(describeTarget(target))
  const db = await connect(target)
  const result = await migrateInventory(db, await import('./inventory.mjs'), {
    by: values.by ?? process.env.USER,
  })
  console.log(JSON.stringify(result, null, 2))
  await db.end()
}
