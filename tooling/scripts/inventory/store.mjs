/**
 * The Inventory pipeline's store: the only code that reads or writes the
 * inventory_* tables. It validates and stores what the steps of a Sweep
 * produce and never judges. Vocabulary: GLOSSARY.md, "Pipeline". Field
 * meanings: app/src/lib/db/schema/inventory.ts. Design: issue #33.
 *
 * Every function takes `db`, a connected pg client (../db/target.mjs), and can
 * be repeated with the same input without storing anything twice. Each write
 * appends a line to the Sweep's log, here and not in the caller, so the log is
 * complete; `sweepReport` reads it back.
 */

import { UUID, one, all, update, insert, inTransaction } from '../db/sql.mjs'

// ============================================================================
// Entities and Categories
// ============================================================================

/** An Entity by id, slug or name. */
export async function findEntity(db, ref) {
  const entity = await one(
    db,
    `SELECT id, name, slug FROM gov_entities WHERE ${UUID.test(ref) ? 'id = $1::uuid' : 'slug = $1 OR name = $1'}`,
    [ref]
  )
  if (!entity) throw new Error(`No Entity "${ref}"`)
  return entity
}

/** A Category by id, key or title, with the id of its root (its own, for a root). */
export async function findCategory(db, ref) {
  const category = await one(
    db,
    `WITH RECURSIVE up AS (
       SELECT id, parent_id, id AS start FROM tax_categories
       WHERE ${UUID.test(ref) ? 'id = $1::uuid' : 'key = $1 OR title = $1'}
       UNION ALL
       SELECT c.id, c.parent_id, up.start FROM tax_categories c JOIN up ON c.id = up.parent_id
     )
     SELECT s.id, s.key, s.title, s.parent_id, up.id AS root_id
     FROM up JOIN tax_categories s ON s.id = up.start WHERE up.parent_id IS NULL`,
    [ref]
  )
  if (!category) throw new Error(`No Category "${ref}"`)
  return category
}

// ============================================================================
// Sweeps
// ============================================================================

const SWEEP = `
  SELECT s.id, s.started_by, s.created_at, s.approved_by, s.approved_at, s.approved_at IS NULL AS open,
         jsonb_build_object('id', e.id, 'name', e.name, 'slug', e.slug) AS entity,
         jsonb_build_object('id', c.id, 'key', c.key, 'title', c.title) AS category
  FROM inventory_sweeps s
  JOIN gov_entities e ON e.id = s.entity_id
  JOIN tax_categories c ON c.id = s.category_id`

async function sweepById(db, sweepId) {
  const sweep = await one(db, `${SWEEP} WHERE s.id = $1`, [sweepId])
  if (!sweep) throw new Error(`No Sweep ${sweepId}`)
  return sweep
}

/** Append a line to a Sweep's log. */
const log = (db, sweepId, action, message, detail = {}) =>
  insert(db, 'inventory_sweep_log', { sweep_id: sweepId, action, message, detail })

/**
 * The open Sweep of an Entity and a root Category: the one already open, or a
 * new one. An Entity has at most one open Sweep per root Category, so this is
 * also how an interrupted Sweep is resumed.
 * @param {{ entity: string, category: string, by: string }} options
 *   entity: id, slug or name. category: id, key or title of a root Category.
 *   by: who is asking, a person's name or the name of the skill or agent.
 * @returns the Sweep, with its `entity`, its `category` and `open`.
 */
export async function startSweep(db, { entity, category, by }) {
  const e = await findEntity(db, entity)
  const c = await findCategory(db, category)
  if (c.parent_id) throw new Error(`"${c.title}" is not a root Category: a Sweep covers one root Category and everything beneath it`)
  return inTransaction(db, async () => {
    // Two sessions asking at once get the same Sweep: the second insert gives way.
    const started = await one(
      db,
      `INSERT INTO inventory_sweeps (entity_id, category_id, started_by) VALUES ($1, $2, $3)
       ON CONFLICT (entity_id, category_id) WHERE approved_at IS NULL DO NOTHING RETURNING id`,
      [e.id, c.id, by]
    )
    if (started) {
      await log(db, started.id, 'sweep.started', `Sweep of ${e.name}, ${c.title}, started by ${by}`)
      return sweepById(db, started.id)
    }
    const open = await one(
      db,
      `SELECT id FROM inventory_sweeps WHERE entity_id = $1 AND category_id = $2 AND approved_at IS NULL`,
      [e.id, c.id]
    )
    await log(db, open.id, 'sweep.resumed', `Resumed by ${by}`)
    return sweepById(db, open.id)
  })
}

/**
 * Close a Sweep: the user has decided on what it proposed. An approved Sweep
 * takes no more work; asking for its Entity and root Category again starts a
 * new one.
 * @param {{ sweepId: string, by: string }} options  by: who approved.
 * @returns the Sweep, no longer open.
 */
export async function approveSweep(db, { sweepId, by }) {
  const sweep = await sweepById(db, sweepId)
  if (!sweep.open) throw new Error(`Sweep ${sweepId} is already approved, by ${sweep.approved_by}`)
  return inTransaction(db, async () => {
    await update(db, 'inventory_sweeps', sweepId, { approved_by: by, approved_at: new Date() })
    await log(db, sweepId, 'sweep.approved', `Approved by ${by}`)
    return sweepById(db, sweepId)
  })
}

// ============================================================================
// Report
// ============================================================================

/**
 * The story of a Sweep, read from its rows and its log: which Entity and root
 * Category, who started it, whether it is open or who approved it, and every
 * line the store logged, oldest first. It reads the same after an
 * interruption: the log stops where the Sweep stopped.
 * @returns {{ sweep, log: { at, action, message, detail }[] }}
 */
export async function sweepReport(db, sweepId) {
  return {
    sweep: await sweepById(db, sweepId),
    log: await all(db, `SELECT at, action, message, detail FROM inventory_sweep_log WHERE sweep_id = $1 ORDER BY seq`, [sweepId]),
  }
}

/**
 * What of an Entity has been swept: each root Category, in the tree's order,
 * with its last approved Sweep and the Sweep open on it now, each or both
 * empty.
 * @param {{ entity: string }} options  entity: id, slug or name.
 * @returns {{ category: { id, key, title },
 *   last_approved: { id, started_by, created_at, approved_by, approved_at } | null,
 *   open_sweep: { id, started_by, created_at } | null }[]}
 */
export async function sweepCoverage(db, { entity }) {
  const e = await findEntity(db, entity)
  return all(
    db,
    `SELECT jsonb_build_object('id', c.id, 'key', c.key, 'title', c.title) AS category,
            (SELECT jsonb_build_object('id', s.id, 'started_by', s.started_by, 'created_at', s.created_at,
                                       'approved_by', s.approved_by, 'approved_at', s.approved_at)
             FROM inventory_sweeps s WHERE s.entity_id = $1 AND s.category_id = c.id AND s.approved_at IS NOT NULL
             ORDER BY s.approved_at DESC LIMIT 1) AS last_approved,
            (SELECT jsonb_build_object('id', s.id, 'started_by', s.started_by, 'created_at', s.created_at)
             FROM inventory_sweeps s WHERE s.entity_id = $1 AND s.category_id = c.id AND s.approved_at IS NULL) AS open_sweep
     FROM tax_categories c WHERE c.parent_id IS NULL ORDER BY c.order_index`,
    [e.id]
  )
}
