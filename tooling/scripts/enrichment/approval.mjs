/**
 * The approval of a Pass: one table, least sure first, and for icon Edits a
 * contact sheet that draws them as citizens will see them. The user decides
 * the Edits (`pnpm research edits`, or `pnpm enrichment gaps answer` to give
 * the right value), then approves the Pass. Read only, except for the sheet's
 * HTML file. Vocabulary: GLOSSARY.md, "Pipeline".
 */

import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { all } from '../db/sql.mjs'
import { pendingEdits } from '../research/edits.mjs'
import { iconWarnings } from '../research/icons.mjs'
import { describeDocument } from '../documents/store.mjs'
import { passReport } from './store.mjs'

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))

// The root Category key of each Category: the tile's color.
const ROOT_KEY = `(WITH RECURSIVE up AS (SELECT id, parent_id, key FROM tax_categories WHERE id = p.category_id
                                       UNION ALL SELECT c.id, c.parent_id, c.key FROM tax_categories c JOIN up ON c.id = up.parent_id)
                  SELECT key FROM up WHERE parent_id IS NULL)`

/**
 * Everything the user decides on at the end of a Pass.
 * @returns {{ pass, counts,
 *   edits: object[]  pending Edits of the Pass, least sure first (as
 *     pendingEdits), each with its `gap` (field, record; for a read value its
 *     `quote` and `document`, or the `cited` Documents of a description, and
 *     the values it replaces, `superseded`) and `warnings`; a target Edit
 *     with its `provision` (id, title, entity), and its own quote and Document;
 *   questions: object[]  Gaps waiting for the user's answer (the question in waiting_on);
 *   documents: object[]  Gaps waiting for a Document (what it should hold in waiting_on);
 *   no_fit: object[]  Gaps nothing in the vocabulary fits (what is missing in reason);
 *   not_found: object[]  read Gaps no consulted Document states }}
 */
export async function approvalTable(db, passId) {
  const { pass, counts, gaps } = await passReport(db, passId)
  const gapOf = Object.fromEntries(gaps.map((g) => [g.id, g]))
  const edits = []
  for (const edit of await pendingEdits(db, { passId })) {
    const gap = gapOf[edit.gap_id]
    const record = (await db.query(`SELECT * FROM ${edit.target_table} WHERE id = $1`, [edit.target_id])).rows[0]
    const warnings = 'icon' in edit.payload ? await iconWarnings(db, record, edit.payload.icon) : []
    // A target is read on its own: its quote and Document are its entry in the Gap's value.
    const read = edit.operation === 'target' ? (gap?.value ?? []).find((t) => t.provision_id === edit.payload.provision_id) ?? {} : gap
    const shown = gap && {
      id: gap.id,
      field: gap.field,
      record: gap.record,
      quote: read.quote ?? null,
      document: read.document_id ? await describeDocument(db, read.document_id, gap.record.entity_id) : null,
      cited: await Promise.all(gap.cited_ids.map((id) => describeDocument(db, id, gap.record.entity_id))),
      superseded: gap.superseded,
    }
    // The Provision a target Edit names, and its Entity: it may be another's.
    const provision =
      edit.operation === 'target'
        ? (
            await db.query(`SELECT p.id, p.title, e.name AS entity FROM gov_provisions p JOIN gov_entities e ON e.id = p.entity_id WHERE p.id = $1`, [
              edit.payload.provision_id,
            ])
          ).rows[0]
        : undefined
    edits.push({ ...edit, gap: shown, warnings, ...(provision && { provision }) })
  }
  const outcome = (o, waitingFor) => gaps.filter((g) => g.outcome === o && (!waitingFor || g.waiting_for === waitingFor))
  return {
    pass,
    counts,
    edits,
    questions: outcome('waiting', 'answer'),
    documents: outcome('waiting', 'document'),
    no_fit: outcome('no-fit'),
    not_found: outcome('not-found'),
  }
}

/**
 * What the contact sheet draws: each leaf Category with a pending icon Edit
 * of the Pass, with every Provision of the Entity in it, its icon now and the
 * one proposed, so a proposal is judged among its siblings.
 * @returns {{ title, groups: { category, rows: { title, root, current, proposed, editId, confidence, warnings }[] }[] }}
 */
export async function iconSheet(db, passId) {
  const { pass, edits } = await approvalTable(db, passId)
  const icons = edits.filter((e) => 'icon' in e.payload)
  const proposedFor = Object.fromEntries(icons.map((e) => [e.target_id, e]))
  const categories = await all(
    db,
    `SELECT DISTINCT k.id, k.title FROM gov_provisions p JOIN tax_categories k ON k.id = p.category_id WHERE p.id = ANY($1::uuid[]) ORDER BY k.title`,
    [icons.map((e) => e.target_id)]
  )
  const groups = []
  for (const category of categories) {
    const provisions = await all(
      db,
      `SELECT p.id, p.title, p.icon, ${ROOT_KEY} AS root FROM gov_provisions p WHERE p.entity_id = $1 AND p.category_id = $2 ORDER BY p.title`,
      [pass.entity.id, category.id]
    )
    groups.push({
      category: category.title,
      rows: provisions.map((p) => {
        const edit = proposedFor[p.id]
        return {
          title: p.title,
          root: p.root,
          current: p.icon,
          proposed: edit?.payload.icon ?? null,
          editId: edit?.id ?? null,
          confidence: edit?.confidence ?? null,
          warnings: edit?.warnings ?? [],
        }
      }),
    })
  }
  return { title: `Icons proposed by the Pass of ${pass.entity.name}, ${pass.category.title}`, groups }
}

/**
 * Write the contact sheet of a Pass as an HTML file, drawn by the app's own
 * icon component (contact-sheet.mjs, run with tsx). Nothing is written when
 * the Pass proposes no icon.
 * @param {{ out?: string }} [options]  out: the file; default, in the system's temporary directory.
 * @returns the file's path, or null.
 */
export async function writeIconSheet(db, passId, { out } = {}) {
  const sheet = await iconSheet(db, passId)
  if (!sheet.groups.length) return null
  const file = out ?? join(tmpdir(), `pint-icons-${passId}.html`)
  execFileSync(join(ROOT, 'node_modules/.bin/tsx'), ['--tsconfig', join(ROOT, 'tooling/scripts/enrichment/tsconfig.json'), join(ROOT, 'tooling/scripts/enrichment/contact-sheet.mjs'), file], {
    input: JSON.stringify(sheet),
    stdio: ['pipe', 'inherit', 'inherit'],
  })
  return file
}
