/**
 * What the Enrichment tests stand on: an Entity of their own, made for the
 * run, with Provisions under it, so no other test file's Sweeps or Passes
 * meet theirs. Everything made here carries the run's tag and is removed by
 * `cleanUp`.
 */

import { randomUUID } from 'node:crypto'
import { resolveTarget, connect } from '../db/target.mjs'
import { findCategory } from '../inventory/store.mjs'

/** A tag unique to the run, a name to start and approve by, and a connection. */
export async function setUp() {
  const tag = `t${randomUUID().slice(0, 8)}`
  return { tag, by: `test:${tag}`, db: await connect(resolveTarget({ prod: false })) }
}

let n = 0

/** An Entity made for the test. @returns its row. */
export async function entity(db, tag, name = 'Borgo') {
  const slug = `${tag}-${name.toLowerCase()}-${++n}`
  return (
    await db.query(`INSERT INTO gov_entities (name, slug, language, type) VALUES ($1, $2, 'it', 'city') RETURNING *`, [
      `${name} ${tag}`,
      slug,
    ])
  ).rows[0]
}

/** A Provision of an Entity in a Category (key), as the Inventory would have accepted it. @returns its row. */
export async function provision(db, entityRow, { title, category, icon = null, ideaId = null }) {
  const c = await findCategory(db, category)
  const slug = `${entityRow.slug}-${title.toLowerCase().replace(/\W+/g, '-')}-${++n}`
  return (
    await db.query(
      `INSERT INTO gov_provisions (entity_id, title, slug, category_id, icon, idea_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [entityRow.id, title, slug, c.id, icon && JSON.stringify(icon), ideaId]
    )
  ).rows[0]
}

/** Remove everything the run made, and end the connection. */
export async function cleanUp({ db, tag, by }) {
  try {
    await db.query(`DELETE FROM research_edits WHERE proposed_by = $1 OR decided_by = $1`, [by])
    await db.query(`DELETE FROM enrichment_passes WHERE started_by = $1`, [by])
    await db.query(`DELETE FROM inventory_sweeps WHERE started_by = $1`, [by])
    await db.query(`DELETE FROM gov_entities WHERE slug LIKE $1`, [`${tag}-%`])
  } finally {
    await db.end()
  }
}
