/**
 * The approval of a Pass: one table, least sure first; for relevance Edits a
 * list ranked by level; for icon Edits a contact sheet, and for artifact Edits
 * a preview, that draw them as citizens will see them. The user decides
 * the Edits (`pnpm research edits`, or `pnpm enrichment gaps answer` to give
 * the right value), then approves the Pass. Read only, except for the sheets'
 * HTML files. Vocabulary: GLOSSARY.md, "Pipeline".
 */

import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { one, all } from '../db/sql.mjs'
import { tableEdits } from '../research/edits.mjs'
import { iconWarningsOf } from '../research/icons.mjs'
import { describeDocuments } from '../documents/store.mjs'
import { passReport, rankedRelevance } from './store.mjs'

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))

// The root Category key of each Category: the tile's color.
const ROOT_KEY = `(WITH RECURSIVE up AS (SELECT id, parent_id, key FROM tax_categories WHERE id = p.category_id
                                       UNION ALL SELECT c.id, c.parent_id, c.key FROM tax_categories c JOIN up ON c.id = up.parent_id)
                  SELECT key FROM up WHERE parent_id IS NULL)`

// Provisions by id, each its row with the name of its Entity.
async function provisionsById(db, ids) {
  const rows = await all(db, `SELECT p.*, e.name AS entity FROM gov_provisions p JOIN gov_entities e ON e.id = p.entity_id WHERE p.id = ANY($1::uuid[])`, [ids])
  return new Map(rows.map((r) => [r.id, r]))
}

/**
 * Everything the user decides on at the end of a Pass.
 * @returns {{ pass, counts,
 *   edits: object[]  pending Edits of the Pass, least sure first (as
 *     pendingEdits), each with its `gap` (field, record; for a read value its
 *     `quote` and `document`, or the `cited` Documents of a description, and
 *     the values it replaces, `superseded`) and `warnings`; a target Edit
 *     with its `provision` (id, title, entity), and its own quote and Document;
 *     a figure or a change Edit too, with the `figure` or the `change` it
 *     corrects, as it is now; and an artifact Edit with the `artifact` it
 *     replaces or removes, its Documents under `cited`.
 *     Not those of relevance, which are in:
 *   relevance: object | null  the ranked list, as rankedRelevance;
 *   questions: object[]  Gaps waiting for the user's answer (the question in waiting_on);
 *   documents: object[]  Gaps waiting for a Document (what it should hold in waiting_on);
 *   no_fit: object[]  Gaps nothing in the vocabulary fits (what is missing in reason);
 *   not_found: object[]  read Gaps no consulted Document states }}
 */
export async function approvalTable(db, passId) {
  const { pass, counts, gaps } = await passReport(db, passId)
  const gapOf = Object.fromEntries(gaps.map((g) => [g.id, g]))
  const pending = await tableEdits(db, { passId })
  // One query for each kind of thing the Edits name, however many Edits there
  // are: asked Edit by Edit, a Pass of 400 takes minutes on production.
  const icons = pending.filter((e) => 'icon' in e.payload)
  const provisions = await provisionsById(db, [...icons.map((e) => e.target_id), ...pending.filter((e) => e.operation === 'target').map((e) => e.payload.provision_id)])
  const iconWarnings = await iconWarningsOf(db, icons.map((e) => ({ provision: provisions.get(e.target_id), icon: e.payload.icon })))
  const warningsOf = new Map(icons.map((e, i) => [e.id, iconWarnings[i]]))
  // The Figures that figure Edits correct, as they are now.
  const figures = await all(db, `SELECT id, label, value::float8 AS value, unit, standing, day::text FROM gov_figures WHERE id = ANY($1::uuid[])`, [
    pending.filter((e) => e.operation === 'figure').map((e) => e.payload.figure_id).filter(Boolean),
  ])
  // The Changes that change Edits correct, as they are now.
  const changes = await all(db, `SELECT id, kind, date::text, type, seen, description, field, old_value, new_value FROM gov_changes WHERE id = ANY($1::uuid[])`, [
    pending.filter((e) => e.operation === 'change').map((e) => e.payload.change_id).filter(Boolean),
  ])
  // The Artifacts that artifact Edits replace or remove, as they are now.
  const artifacts = await all(db, `SELECT id, title, description, type, content, as_of::text, note FROM kno_artifacts WHERE id = ANY($1::uuid[])`, [
    pending.filter((e) => e.operation === 'artifact').map((e) => e.payload.artifact_id).filter(Boolean),
  ])
  // What a read value rests on. A target is read on its own: its quote and
  // Document are its entry in the Gap's value. A Figure's or a Change's are on its Edit.
  const readOf = (edit) => {
    const gap = gapOf[edit.gap_id]
    if (['figure', 'change'].includes(edit.operation)) return { quote: edit.payload.quote, document_id: edit.document_ids[0] }
    if (edit.operation === 'artifact') return {}
    return edit.operation === 'target' ? (gap?.value ?? []).find((t) => t.provision_id === edit.payload.provision_id) ?? {} : gap
  }
  // The Documents a value is written or built from.
  const citedBy = (edit) => (edit.operation === 'artifact' ? edit.document_ids : gapOf[edit.gap_id].cited_ids)
  const named = pending.filter((e) => gapOf[e.gap_id]).flatMap((e) => [readOf(e).document_id, ...citedBy(e)])
  const documents = await describeDocuments(db, [...new Set(named.filter(Boolean))], pass.entity.id)
  const edits = pending.map((edit) => {
    const gap = gapOf[edit.gap_id]
    const read = readOf(edit)
    const shown = gap && {
      id: gap.id,
      field: gap.field,
      record: gap.record,
      quote: read.quote ?? null,
      document: read.document_id ? documents.get(read.document_id) : null,
      cited: citedBy(edit).map((id) => documents.get(id)),
      superseded: gap.superseded,
    }
    // The Provision a target Edit names, and its Entity: it may be another's.
    const { id, title, entity } = (edit.operation === 'target' && provisions.get(edit.payload.provision_id)) || {}
    const figure = figures.find((f) => f.id === edit.payload.figure_id)
    const change = changes.find((c) => c.id === edit.payload.change_id)
    const artifact = artifacts.find((a) => a.id === edit.payload.artifact_id)
    return { ...edit, gap: shown, warnings: warningsOf.get(edit.id) ?? [], ...(id && { provision: { id, title, entity } }), ...(figure && { figure }), ...(change && { change }), ...(artifact && { artifact }) }
  })
  const outcome = (o, waitingFor) => gaps.filter((g) => g.outcome === o && (!waitingFor || g.waiting_for === waitingFor))
  return {
    pass,
    counts,
    edits,
    relevance: await rankedRelevance(db, pass, gaps),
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
 * @param table  the Pass's approval table (approvalTable).
 * @returns {{ title, groups: { category, rows: { id, title, root, current, proposed, editId, confidence, warnings }[] }[] }}
 */
export async function iconSheet(db, { pass, edits }) {
  const icons = edits.filter((e) => 'icon' in e.payload)
  const proposedFor = Object.fromEntries(icons.map((e) => [e.target_id, e]))
  const categories = await all(
    db,
    `SELECT DISTINCT k.id, k.title FROM gov_provisions p JOIN tax_categories k ON k.id = p.category_id WHERE p.id = ANY($1::uuid[]) ORDER BY k.title`,
    [icons.map((e) => e.target_id)]
  )
  const provisions = await all(
    db,
    `SELECT p.id, p.title, p.icon, p.category_id, ${ROOT_KEY} AS root FROM gov_provisions p WHERE p.entity_id = $1 AND p.category_id = ANY($2::uuid[]) ORDER BY p.title`,
    [pass.entity.id, categories.map((c) => c.id)]
  )
  const groups = categories.map((category) => ({
    category: category.title,
    rows: provisions
      .filter((p) => p.category_id === category.id)
      .map((p) => {
        const edit = proposedFor[p.id]
        return {
          id: p.id,
          title: p.title,
          root: p.root,
          current: p.icon,
          proposed: edit?.payload.icon ?? null,
          editId: edit?.id ?? null,
          confidence: edit?.confidence ?? null,
          warnings: edit?.warnings ?? [],
        }
      }),
  }))
  return { title: `Icons proposed by the Pass of ${pass.entity.name}, ${pass.category.title}`, groups }
}

/**
 * Write the contact sheet of a Pass as an HTML file, drawn by the app's own
 * icon component (contact-sheet.mjs, run with tsx). Nothing is written when
 * the Pass proposes no icon.
 * @param table  the Pass's approval table (approvalTable).
 * @param {{ out?: string }} [options]  out: the file; default, in the system's temporary directory.
 * @returns the file's path, or null.
 */
export async function writeIconSheet(db, table, { out } = {}) {
  const sheet = await iconSheet(db, table)
  if (!sheet.groups.length) return null
  return drawSheet('icons', sheet, out ?? join(tmpdir(), `pint-icons-${table.pass.id}.html`))
}

// Draw a sheet with the app's components (contact-sheet.mjs, run with tsx). @returns the file's path.
function drawSheet(kind, sheet, file) {
  execFileSync(
    join(ROOT, 'node_modules/.bin/tsx'),
    ['--tsconfig', join(ROOT, 'tooling/scripts/enrichment/tsconfig.json'), join(ROOT, 'tooling/scripts/enrichment/contact-sheet.mjs'), kind, file],
    { input: JSON.stringify(sheet), stdio: ['pipe', 'inherit', 'inherit'] }
  )
  return file
}

/**
 * What the preview draws: each Artifact the Pass proposes, as its page would
 * show it once applied, and the one it replaces. Those only removed are not in it.
 * @param table  the Pass's approval table (approvalTable).
 * @returns {{ title, locale, items: { editId, confidence, record, proposed, current }[] }}
 */
export async function artifactSheet(db, { pass, edits }) {
  const proposed = edits.filter((e) => e.operation === 'artifact' && e.payload.content)
  const named = await all(
    db,
    `SELECT d.id, d.title, d.url, p.name AS publisher, s.artifact_id
     FROM sou_documents d LEFT JOIN sou_publishers p ON p.id = d.publisher_id
     LEFT JOIN kno_artifact_sources s ON s.document_id = d.id AND s.artifact_id = ANY($2::uuid[])
     WHERE d.id = ANY($1::uuid[]) OR s.artifact_id IS NOT NULL ORDER BY d.title`,
    [proposed.flatMap((e) => e.document_ids), proposed.map((e) => e.artifact?.id).filter(Boolean)]
  )
  const { language } = await one(db, `SELECT language FROM gov_entities WHERE id = $1`, [pass.entity.id])
  // As the page reads it: getArtifacts (app/src/lib/actions/artifacts.ts).
  const drawn = ({ id, title, description = null, type, content, as_of, note }, isSource) => ({
    id, title, description, type, content, asOf: as_of, note,
    sources: [...new Map(named.filter(isSource).map((d) => [d.id, d])).values()],
  })
  return {
    title: `Artifacts proposed by the Pass of ${pass.entity.name}, ${pass.category.title}`,
    locale: language ?? 'en',
    items: proposed.map((e) => ({
      editId: e.id,
      confidence: e.confidence,
      record: e.gap?.record.title ?? e.target.title,
      proposed: drawn({ ...e.artifact, ...e.payload, id: e.id }, (d) => e.document_ids.includes(d.id)),
      current: e.artifact ? drawn(e.artifact, (d) => d.artifact_id === e.artifact.id) : null,
    })),
  }
}

/**
 * Write the preview of a Pass's Artifacts as an HTML file, drawn by the
 * component the app's pages use. Nothing is written when it proposes none.
 * @param table, options  as writeIconSheet.
 * @returns the file's path, or null.
 */
export async function writeArtifactSheet(db, table, { out } = {}) {
  const sheet = await artifactSheet(db, table)
  if (!sheet.items.length) return null
  return drawSheet('artifacts', sheet, out ?? join(tmpdir(), `pint-artifacts-${table.pass.id}.html`))
}
