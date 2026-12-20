/**
 * The approval table: where every Sweep ends. The user reads it, overturns
 * Verdicts, answers questions and approves or rejects Edits (`pnpm research
 * edits`), then approves the Sweep. Read only. Vocabulary: GLOSSARY.md,
 * "Pipeline".
 */

import { all } from '../db/sql.mjs'
import { sweepReport, findCandidates, WAITING_FOR } from './store.mjs'
import { pendingEdits } from '../research/edits.mjs'

/**
 * The Provisions of an Entity under a root Category as a tree, as they would
 * stand once the pending Edits given are applied: what the user is about to
 * approve, seen as citizens will see it. One group per sub-area (a Category
 * directly under the root; the root itself for what sits on it), in the
 * tree's order; in each, the Provisions with no parent, and under each its
 * children, by title. A child is listed under its parent, whatever its own
 * Category. It informs and decides nothing: a long sub-area is a reason to
 * ask the parent question again, never to make a parent up.
 * @param {{ entityId, rootId, edits: object[] (as pendingEdits) }} options
 * @returns {{ category: { key, title }, top_level: number, provisions: node[] }[]}
 *   node: { title, slug, pending: 'create' | 'update' | null,
 *   under?: title of a parent outside the root, children: node[] }
 */
export async function provisionTree(db, { entityId, rootId, edits }) {
  const categories = await all(
    db,
    `WITH RECURSIVE down AS (
       SELECT id, key, title, order_index, id AS area, 0 AS depth FROM tax_categories WHERE id = $1
       UNION ALL
       SELECT t.id, t.key, t.title, t.order_index, CASE WHEN down.depth = 0 THEN t.id ELSE down.area END, down.depth + 1
       FROM tax_categories t JOIN down ON t.parent_id = down.id)
     SELECT * FROM down`,
    [rootId]
  )
  const categoryOf = new Map(categories.map((c) => [c.id, c]))
  const provisions = await all(db, `SELECT id, title, slug, parent_id, category_id FROM gov_provisions WHERE entity_id = $1`, [entityId])
  // Every Provision of the Entity, so a parent under another root can be named.
  const nodes = new Map(provisions.map((p) => [p.id, { ...p, pending: null }]))

  const creates = edits.filter((e) => e.operation === 'create' && e.target_table === 'gov_provisions')
  if (creates.length) {
    const candidates = await findCandidates(db, { entity: entityId })
    const byId = new Map(candidates.map((c) => [c.id, c]))
    const byKey = new Map(candidates.map((c) => [c.key, c]))
    const nodeOf = (c) => c.provision_id ?? `candidate:${c.id}`
    for (const edit of creates) {
      const c = byId.get(edit.candidate_id)
      const parent = c.parent_key ? byKey.get(c.parent_key) : null
      nodes.set(nodeOf(c), {
        id: nodeOf(c),
        title: edit.payload.title ?? c.title,
        slug: c.key,
        parent_id: parent ? nodeOf(parent) : null,
        category_id: edit.payload.category_id ?? c.category.id,
        pending: 'create',
      })
    }
  }
  for (const edit of edits.filter((e) => e.target_table === 'gov_provisions' && nodes.has(e.target_id))) {
    if (edit.operation === 'update') Object.assign(nodes.get(edit.target_id), edit.payload, { pending: 'update' })
    if (edit.operation === 'remove') nodes.delete(edit.target_id)
    if (edit.operation === 'merge') {
      for (const node of nodes.values()) if (node.parent_id === edit.merge_source_id) node.parent_id = edit.target_id
      nodes.delete(edit.merge_source_id)
    }
  }

  const underRoot = [...nodes.values()].filter((n) => categoryOf.has(n.category_id))
  const shown = new Set(underRoot.map((n) => n.id))
  const byTitle = (a, b) => a.title.localeCompare(b.title)
  const asNode = (n) => ({
    title: n.title,
    slug: n.slug,
    pending: n.pending,
    ...(n.parent_id && !shown.has(n.parent_id) && nodes.has(n.parent_id) ? { under: nodes.get(n.parent_id).title } : {}),
    children: underRoot.filter((child) => child.parent_id === n.id).sort(byTitle).map(asNode),
  })
  const areas = categories.filter((c) => c.depth <= 1).sort((a, b) => a.depth - b.depth || a.order_index - b.order_index || byTitle(a, b))
  return areas
    .map((area) => {
      const top = underRoot.filter((n) => categoryOf.get(n.category_id).area === area.id && !(n.parent_id && shown.has(n.parent_id)))
      return { category: { key: area.key, title: area.title }, top_level: top.length, provisions: top.sort(byTitle).map(asNode) }
    })
    .filter((area) => area.provisions.length)
}

/**
 * Everything the user decides on at the end of a Sweep.
 * @returns {{ sweep,
 *   verdicts: object[]  every Candidate the Sweep recorded or changed that has
 *     a Verdict, rejections included, as findCandidates, by title;
 *   edits: object[]  the Sweep's pending Edits, least sure first, as pendingEdits;
 *   questions: object[]  Candidates of the Entity under the Sweep's root
 *     waiting for the user's answer (the question in waiting_on);
 *   open: { [waiting_for]: n }  how many Candidates of the Entity under the
 *     Sweep's root are open, by what they wait for, whichever Sweep recorded them;
 *   tree: the root's Provisions as they would stand with the pending Edits
 *     applied (provisionTree);
 *   since: what changed since the last Sweep of the root (sinceLastSweep);
 *   no_longer_seen: records under the root no current Document names, listed
 *     for the user with no Edit (noLongerSeen) }}
 */
export async function approvalTable(db, sweepId) {
  const { sweep, since, candidates } = await sweepReport(db, sweepId)
  const under = { entity: sweep.entity.id, category: sweep.category.id }
  const open = {}
  for (const waitingFor of WAITING_FOR) open[waitingFor] = (await findCandidates(db, { ...under, waitingFor })).length
  const edits = await pendingEdits(db, { sweepId })
  return {
    sweep,
    verdicts: candidates.filter((c) => c.verdict),
    edits,
    tree: await provisionTree(db, { entityId: sweep.entity.id, rootId: sweep.category.id, edits }),
    questions: await findCandidates(db, { ...under, waitingFor: 'answer' }),
    open,
    since,
    no_longer_seen: since.no_longer_seen,
  }
}
