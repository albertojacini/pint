/**
 * What the Enrichment tests stand on: an Entity of their own, made for the
 * run, with Provisions under it, so no other test file's Sweeps or Passes
 * meet theirs. Everything made here carries the run's tag and is removed by
 * `cleanUp`.
 */

import { randomUUID } from 'node:crypto'
import { resolveTarget, connect } from '../db/target.mjs'
import { findCategory } from '../inventory/store.mjs'
import { supplyDocument, declareSite } from '../documents/store.mjs'
import { fieldOf } from './fields.mjs'
import { passGaps, recordGap } from './store.mjs'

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

// What a described Provision has, so a Pass makes it no read Gap: over, with
// past days, a tagline and a description.
const DESCRIBED = { status: 'ended', tagline: 'Una riga.', starts_on: '2000-01-01', ends_on: '2001-01-01', description: 'Descritta.' }

/**
 * A Provision of an Entity in a Category (key), as the Inventory would have
 * accepted it. Described (no read field empty or out of date) unless
 * `described` is false, and given a relevance, so a Pass makes it no relevance
 * Gap; `fields` sets columns over that.
 * @returns its row.
 */
export async function provision(db, entityRow, { title, category, icon = null, ideaId = null, described = true, ...given }) {
  const fields = { relevance: 2, ...(described ? DESCRIBED : {}), ...given }
  const c = await findCategory(db, category)
  const slug = `${entityRow.slug}-${title.toLowerCase().replace(/\W+/g, '-')}-${++n}`
  const columns = Object.keys(fields)
  return (
    await db.query(
      `INSERT INTO gov_provisions (entity_id, title, slug, category_id, icon, idea_id${columns.map((k) => `, ${k}`).join('')})
       VALUES ($1, $2, $3, $4, $5, $6${columns.map((_, i) => `, $${i + 7}`).join('')}) RETURNING *`,
      [entityRow.id, title, slug, c.id, icon && JSON.stringify(icon), ideaId, ...Object.values(fields)]
    )
  ).rows[0]
}

/** An Initiative of an Entity in a Category (key), as the Inventory would have accepted it, with a relevance and a tagline. @returns its row. */
export async function initiative(db, entityRow, { title, category, status = null, ...given }) {
  const fields = { relevance: 2, tagline: 'Una riga.', ...given }
  const c = await findCategory(db, category)
  const slug = `${entityRow.slug}-${title.toLowerCase().replace(/\W+/g, '-')}-${++n}`
  const columns = Object.keys(fields)
  return (
    await db.query(
      `INSERT INTO gov_initiatives (entity_id, title, slug, category_id, status${columns.map((k) => `, ${k}`).join('')})
       VALUES ($1, $2, $3, $4, $5${columns.map((_, i) => `, $${i + 6}`).join('')}) RETURNING *`,
      [entityRow.id, title, slug, c.id, status, ...Object.values(fields)]
    )
  ).rows[0]
}

/** An Administration of an Entity, in office from a day to a day (or still). @returns its row. */
export async function administration(db, entityRow, { from, to = null, name = 'Giunta' }) {
  return (
    await db.query(
      `INSERT INTO gov_administrations (entity_id, name, term_start, term_end, status) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [entityRow.id, `${name} ${from}`, from, to, to ? 'historical' : 'active']
    )
  ).rows[0]
}

/**
 * A Document of the run: `text` at an address on a host of the run's.
 * @param {{ site?: string, path?: string, text: string, tier?: 'verified'|'unverified', own?: object }} options
 *   site: the host's first label, one Publisher per site. tier: the
 *   Publisher's. own: an Entity whose own site it is (official).
 * @returns {{ id, change, obtained }}
 */
export async function document(db, tag, { site = 'news', path, text, tier, own }) {
  const host = `${site}.${tag}.example.test`
  const url = `https://${host}/${path ?? ++n}`
  if (own) await declareSite(db, { entity: own, host })
  const stored = await supplyDocument(db, { url, file: 'page.txt', bytes: Buffer.from(text) })
  if (tier) await db.query(`UPDATE sou_publishers SET reliability_tier = $1 WHERE $2 = ANY(hosts)`, [tier, host])
  return { ...stored, url }
}

/** Link a record to Documents as its sources, as the Inventory would have. */
export async function linkSource(db, recordRow, documentId, kind = 'provision') {
  await db.query(`INSERT INTO gov_record_documents (${kind}_id, document_id) VALUES ($1, $2)`, [recordRow.id, documentId])
}

/**
 * Gaps without those of the open-ended fields (figures, changes, artifacts), which every record
 * has, not applicable unless its relevance is high: for tests of the others.
 */
export const closedFields = (gaps) => gaps.filter((g) => !fieldOf(g.record_table, g.field).openEnded)

/** Settle as not found a Pass's open Gaps of the open-ended fields other than `field`, the one under test. */
export async function settleOthers({ db, tag, by }, pass, field) {
  const others = (await passGaps(db, pass.id, { outcome: 'open' })).filter((g) => g.field !== field && fieldOf(g.record_table, g.field).openEnded)
  if (!others.length) return
  const { id } = await document(db, tag, { text: 'Niente.' })
  for (const g of others) await recordGap(db, { gapId: g.id, by, outcome: 'not-found', consulted_ids: [id] })
}

/** Remove everything the run made, and end the connection. */
export async function cleanUp({ db, tag, by }) {
  try {
    await db.query(`DELETE FROM research_edits WHERE proposed_by = $1 OR decided_by = $1`, [by])
    await db.query(`DELETE FROM enrichment_passes WHERE started_by = $1`, [by])
    await db.query(`DELETE FROM inventory_sweeps WHERE started_by = $1`, [by])
    // Changes point at their record with no foreign key.
    await db.query(
      `DELETE FROM gov_changes WHERE target_id IN (
         SELECT id FROM gov_provisions WHERE slug LIKE $1 UNION ALL SELECT id FROM gov_initiatives WHERE slug LIKE $1)`,
      [`${tag}-%`]
    )
    // An Artifact's link would go with its record, the Artifact would not.
    await db.query(
      `DELETE FROM kno_artifacts WHERE id IN (
         SELECT l.artifact_id FROM gov_record_artifacts l
         LEFT JOIN gov_provisions p ON p.id = l.provision_id LEFT JOIN gov_initiatives i ON i.id = l.initiative_id
         WHERE coalesce(p.slug, i.slug) LIKE $1)`,
      [`${tag}-%`]
    )
    await db.query(`DELETE FROM gov_entities WHERE slug LIKE $1`, [`${tag}-%`])
    await db.query(`DELETE FROM sou_documents WHERE url LIKE $1`, [`https://%.${tag}.example.test/%`])
    await db.query(`DELETE FROM sou_publishers WHERE EXISTS (SELECT 1 FROM unnest(hosts) h WHERE h LIKE $1)`, [`%.${tag}.example.test`])
  } finally {
    await db.end()
  }
}
