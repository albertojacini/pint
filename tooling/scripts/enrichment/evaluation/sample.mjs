#!/usr/bin/env node
/**
 * A sample for `pnpm evaluation enrichment`, until the gold file of Milano
 * transport is built from the first prod Passes: a made-up Entity with three
 * records and an open Pass whose read Gaps are recorded from made-up
 * Documents, scored against gold/enrichment-sample--transport-and-infrastructure.json.
 * Local database only (seeded). Run again, it removes the previous sample
 * first.
 *
 *   node tooling/scripts/enrichment/evaluation/sample.mjs
 *   pnpm evaluation enrichment enrichment-sample transport-and-infrastructure
 *
 * Expected: provision status 2 found, 2 right; provision starts_on 2 found,
 * 1 right, 1 wrong; provision ends_on 1 wrong (gold "not stated");
 * provision description 1 found, 1 right, 1 not found; initiative status 1
 * right; initiative target_on 1 not found; one gold record with no record.
 */

import { resolveTarget, connect } from '../../db/target.mjs'
import { findCategory } from '../../inventory/store.mjs'
import { supplyDocument } from '../../documents/store.mjs'
import { startPass, passGaps, recordGap } from '../store.mjs'

const SLUG = 'enrichment-sample'
const HOST = `news.${SLUG}.example.test`
const BY = `sample:${SLUG}`
const ROOT = 'transport-and-infrastructure'

async function removeSample(db) {
  await db.query(`DELETE FROM research_edits WHERE proposed_by = $1 OR decided_by = $1`, [BY])
  await db.query(`DELETE FROM enrichment_passes WHERE started_by = $1`, [BY])
  await db.query(`DELETE FROM gov_entities WHERE slug = $1`, [SLUG])
  await db.query(`DELETE FROM sou_documents WHERE url LIKE $1`, [`https://${HOST}/%`])
  await db.query(`DELETE FROM sou_publishers WHERE $1 = ANY(hosts)`, [HOST])
}

async function record(db, table, entityId, title, category) {
  const c = await findCategory(db, category)
  const slug = `${SLUG}-${title.toLowerCase().replace(/\W+/g, '-')}`
  await db.query(`INSERT INTO ${table} (entity_id, title, slug, category_id) VALUES ($1, $2, $3, $4)`, [entityId, title, slug, c.id])
}

const text = (path, body) => supplyDocument(db, { url: `https://${HOST}/${path}`, file: 'page.txt', bytes: Buffer.from(body) })

const db = await connect(resolveTarget({ prod: false }))
try {
  await removeSample(db)
  const { rows } = await db.query(
    `INSERT INTO gov_entities (name, slug, language, type) VALUES ('Sample', $1, 'it', 'city') RETURNING id`,
    [SLUG]
  )
  const entityId = rows[0].id
  await record(db, 'gov_provisions', entityId, 'Area B', 'traffic-control-and-information')
  await record(db, 'gov_provisions', entityId, 'Area C', 'traffic-control-and-information')
  await record(db, 'gov_initiatives', entityId, 'Prolungamento M5', 'surface-networks')

  const areaB = await text('area-b', 'Area B è attiva dal 25 febbraio 2019 e resterà in vigore fino al 2030.')
  const areaC = await text('area-c', 'Area C, attiva dal 15 gennaio 2012, è la zona a traffico limitato a pagamento del centro.')
  const m5 = await text('m5', 'I lavori del prolungamento della M5 a Monza sono in corso.')

  const pass = await startPass(db, { entity: SLUG, category: ROOT, by: BY })
  const gaps = await passGaps(db, pass.id)
  const gap = (title, field) => gaps.find((g) => g.record.title === title && g.field === field).id
  const proposed = (title, field, value, document, quote) =>
    recordGap(db, { gapId: gap(title, field), by: BY, outcome: 'proposed', value, confidence: 0.8, document_id: document.id, quote })
  const notFound = (title, field, document) =>
    recordGap(db, { gapId: gap(title, field), by: BY, outcome: 'not-found', consulted_ids: [document.id] })

  await proposed('Area B', 'status', 'active', areaB, 'Area B è attiva')
  await proposed('Area B', 'starts_on', '2019-02-25', areaB, 'attiva dal 25 febbraio 2019')
  // Wrong on purpose: "fino al 2030" names no day; the gold has it not stated.
  await proposed('Area B', 'ends_on', '2030-12-31', areaB, 'resterà in vigore fino al 2030')
  await recordGap(db, {
    gapId: gap('Area B', 'description'),
    by: BY,
    outcome: 'proposed',
    value: 'Area B è la zona a basse emissioni di Milano, attiva dal 2019.',
    confidence: 0.8,
    cited_ids: [areaB.id],
  })
  await proposed('Area C', 'status', 'active', areaC, 'Area C, attiva')
  // Wrong on purpose: the Document says the 15th.
  await proposed('Area C', 'starts_on', '2012-01-16', areaC, 'attiva dal 15 gennaio 2012')
  await notFound('Area C', 'description', areaC)
  await proposed('Prolungamento M5', 'status', 'in_progress', m5, 'sono in corso')
  await notFound('Prolungamento M5', 'target_on', m5)
  console.log(`Sample Pass ${pass.id} of ${SLUG}, ${ROOT}: open, its Gaps recorded`)
} finally {
  await db.end()
}
