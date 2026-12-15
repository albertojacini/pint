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
 *
 * Documents (sou_documents) and their Publishers are written here directly,
 * not through Edits: a Document is evidence of what an address said, not a
 * claim Pint shows. Fetching itself is in fetch.mjs.
 */

import { createHash } from 'node:crypto'
import { UUID, one, all, update, insert, inTransaction } from '../db/sql.mjs'
import { fetchText, textOfFile } from './fetch.mjs'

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

// The Sweep, refused when it is no longer open: an approved Sweep takes no more work.
async function openSweep(db, sweepId) {
  const sweep = await sweepById(db, sweepId)
  if (!sweep.open) throw new Error(`Sweep ${sweepId} is approved: start a new one`)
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
// Checklist
// ============================================================================

export const CHECKLIST_OUTCOMES = ['read', 'unavailable', 'not-applicable']

async function checklistEntry(db, sweepId, place) {
  const entry = await one(db, `SELECT * FROM inventory_checklist_entries WHERE sweep_id = $1 AND place = $2`, [sweepId, place])
  if (!entry) throw new Error(`No Checklist entry "${place}" in Sweep ${sweepId}`)
  return entry
}

/**
 * Add places to look to a Sweep's Checklist, at its start or as it goes. A
 * place already on it is left as it is.
 * @param {{ sweepId: string, entries: { place: string, url?: string }[] }} options
 *   place: the name of the place, unique in the Sweep ("Service catalogue").
 *   url: where it starts, when it has one address.
 * @returns the Sweep's whole Checklist, as `sweepChecklist`.
 */
export async function addChecklistEntries(db, { sweepId, entries }) {
  await openSweep(db, sweepId)
  return inTransaction(db, async () => {
    for (const { place, url } of entries) {
      if (!place?.trim()) throw new Error('A Checklist entry needs its place')
      const added = await one(
        db,
        `INSERT INTO inventory_checklist_entries (sweep_id, place, url) VALUES ($1, $2, $3)
         ON CONFLICT (sweep_id, place) DO NOTHING RETURNING id`,
        [sweepId, place, url ?? null]
      )
      if (added) await log(db, sweepId, 'checklist.added', `To look in: ${place}${url ? ` (${url})` : ''}`, { place, url: url ?? null })
    }
    return sweepChecklist(db, sweepId)
  })
}

/**
 * Say how a Checklist entry ended. Saying it again replaces what was said.
 * @param {{ sweepId: string, place: string, outcome: 'read'|'unavailable'|'not-applicable', reason?: string }} options
 *   reason: one sentence; required unless the outcome is `read`.
 * @returns the entry.
 */
export async function closeChecklistEntry(db, { sweepId, place, outcome, reason }) {
  await openSweep(db, sweepId)
  if (!CHECKLIST_OUTCOMES.includes(outcome)) throw new Error(`Outcome "${outcome}": one of ${CHECKLIST_OUTCOMES.join(', ')}`)
  if (outcome !== 'read' && !reason?.trim()) throw new Error(`An entry that is ${outcome} needs the reason`)
  const entry = await checklistEntry(db, sweepId, place)
  return inTransaction(db, async () => {
    await log(db, sweepId, `checklist.${outcome}`, `${place}: ${outcome}${reason ? `. ${reason}` : ''}`, { place })
    return update(db, 'inventory_checklist_entries', entry.id, { outcome, reason: reason ?? null })
  })
}

/**
 * A Sweep's Checklist, in the order the entries were added, each with the
 * Documents collected under it in the order collected, without their text:
 * what collecting found (`change`), how each was obtained, its Publisher and
 * whether that is the Sweep's Entity itself (`own`).
 */
export function sweepChecklist(db, sweepId) {
  return all(
    db,
    `SELECT e.id, e.place, e.url, e.outcome, e.reason,
            COALESCE(
              (SELECT jsonb_agg(jsonb_build_object(
                        'id', d.id, 'url', d.url, 'title', d.title, 'type', d.document_type, 'obtained', d.obtained,
                        'fetched_at', d.fetched_at, 'change', l.change,
                        'publisher', p.name, 'own', p.entity_id IS NOT DISTINCT FROM s.entity_id)
                      ORDER BY l.created_at)
               FROM inventory_checklist_entry_documents l
               JOIN sou_documents d ON d.id = l.document_id
               JOIN sou_publishers p ON p.id = d.publisher_id
               WHERE l.checklist_entry_id = e.id),
              '[]'::jsonb) AS documents
     FROM inventory_checklist_entries e JOIN inventory_sweeps s ON s.id = e.sweep_id
     WHERE e.sweep_id = $1 ORDER BY e.created_at, e.id`,
    [sweepId]
  )
}

// ============================================================================
// Documents
// ============================================================================

export const DOCUMENT_CHANGES = ['new', 'changed', 'unchanged']
export const OBTAINED = ['fetched', 'browser', 'supplied']

// "www.comune.milano.it" -> "comune.milano.it"
const hostOf = (url) => new URL(url).hostname.toLowerCase().replace(/^www\./, '')

/**
 * The Publisher of an address: the one whose host the address is on, or under
 * (a subdomain), the most specific first. An address on no known site gets a
 * Publisher of its own, named after its host and outside every Entity.
 */
async function publisherOf(db, url) {
  const host = hostOf(url)
  const known = await one(
    db,
    `SELECT p.id, p.name, p.entity_id FROM sou_publishers p, unnest(p.hosts) h
     WHERE $1 = h OR $1 LIKE '%.' || h ORDER BY length(h) DESC LIMIT 1`,
    [host]
  )
  if (known) return known
  const { id, name, entity_id } = await insert(db, 'sou_publishers', {
    name: host,
    url: new URL(url).origin,
    publisher_type: 'other',
    hosts: [host],
  })
  return { id, name, entity_id }
}

/** The latest snapshot of an address, if any. */
const latestDocument = (db, url) =>
  one(db, `SELECT id, content_hash FROM sou_documents WHERE url = $1 AND content_hash IS NOT NULL ORDER BY fetched_at DESC, created_at DESC LIMIT 1`, [url])

async function documentFor(db, sweep, documentId, change) {
  const document = await one(
    db,
    `SELECT d.id, d.url, d.title, d.document_type AS type, d.obtained, d.fetched_at, d.content_hash,
            jsonb_build_object('id', p.id, 'name', p.name) AS publisher, p.entity_id IS NOT DISTINCT FROM $2 AS own
     FROM sou_documents d JOIN sou_publishers p ON p.id = d.publisher_id WHERE d.id = $1`,
    [documentId, sweep.entity.id]
  )
  return { ...document, change }
}

// Link a Document to the entry it was collected under, and log what was found.
// The same Document under the same entry is linked once, with what was found
// the first time.
async function collected(db, sweep, entry, documentId, change, obtained) {
  await db.query(
    `INSERT INTO inventory_checklist_entry_documents (checklist_entry_id, document_id, change) VALUES ($1, $2, $3)
     ON CONFLICT DO NOTHING`,
    [entry.id, documentId, change]
  )
  const document = await documentFor(db, sweep, documentId, change)
  await log(db, sweep.id, `document.${change}`, `${document.url} under ${entry.place}: ${change} (${obtained})`, {
    document_id: documentId,
    url: document.url,
    place: entry.place,
    obtained,
  })
  return document
}

/**
 * Store the text of one address as obtained now, under a Checklist entry. A
 * Document is a snapshot: when the extracted text is the address's last
 * Document's, nothing is stored and that Document is the one linked; a
 * changed text is a new Document and the last one stays.
 */
async function storeDocument(db, sweep, entry, { url, type, title, text, obtained }) {
  if (!text?.trim()) throw new Error(`No text for ${url}: an address that gives nothing is an entry left unavailable, not a Document`)
  const hash = createHash('sha256').update(text).digest('hex')
  return inTransaction(db, async () => {
    // Two sessions storing the same address at once take turns.
    await db.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [url])
    const latest = await latestDocument(db, url)
    if (latest?.content_hash === hash) return collected(db, sweep, entry, latest.id, 'unchanged', obtained)
    const publisher = await publisherOf(db, url)
    const { id } = await insert(db, 'sou_documents', {
      publisher_id: publisher.id,
      url,
      title: title ?? null,
      document_type: type,
      text,
      content_hash: hash,
      fetched_at: new Date(),
      obtained,
    })
    return collected(db, sweep, entry, id, latest ? 'changed' : 'new', obtained)
  })
}

const OFFLINE = 'Offline: only stored Documents are served'

/**
 * Fetch an address as a browser would and store its text as a Document under
 * a Checklist entry of the Sweep (see storeDocument for when nothing is
 * stored). A fetch that fails stores nothing, is logged, and throws saying
 * how the address answered: the entry is then left unavailable, or the page
 * is supplied (supplyDocument).
 * @param {{ sweepId: string, place: string, url: string, offline?: boolean }} options
 *   place: the Checklist entry it is collected under.
 *   offline: fetch nothing; serve the address's last stored Document, and
 *   refuse an address with none. For the evaluation.
 * @returns the Document without its text: its `publisher`, whether it is the
 *   Sweep's Entity's `own`, how it was `obtained`, and `change`: new, changed
 *   or unchanged.
 */
export async function collectDocument(db, { sweepId, place, url, offline = false }) {
  const sweep = await openSweep(db, sweepId)
  const entry = await checklistEntry(db, sweepId, place)
  if (offline) {
    const latest = await latestDocument(db, url)
    if (!latest) throw new Error(`${OFFLINE}, and ${url} has none`)
    return inTransaction(db, async () => {
      const { obtained } = await one(db, `SELECT obtained FROM sou_documents WHERE id = $1`, [latest.id])
      return collected(db, sweep, entry, latest.id, 'unchanged', obtained)
    })
  }
  let page
  try {
    page = await fetchText(url)
  } catch (error) {
    await log(db, sweepId, 'document.failed', `${url} under ${place}: ${error.message}`, { url, place })
    throw error
  }
  return storeDocument(db, sweep, entry, { url, ...page, obtained: 'fetched' })
}

/**
 * Store a page or file obtained another way as the Document of an address,
 * exactly as if it had been fetched: a page read through the user's browser,
 * or a file the user supplies when a fetch fails.
 * @param {{ sweepId: string, place: string, url: string, file: string, bytes: Buffer,
 *           obtained?: 'browser'|'supplied', title?: string, offline?: boolean }} options
 *   url: the address the text is of. file: its name, whose extension says how
 *   to read it (.html, .pdf, anything else as text). offline: refused.
 * @returns the Document, as collectDocument.
 */
export async function supplyDocument(db, { sweepId, place, url, file, bytes, obtained = 'supplied', title, offline = false }) {
  if (offline) throw new Error(`${OFFLINE}: nothing is supplied`)
  if (!['browser', 'supplied'].includes(obtained)) throw new Error(`Obtained "${obtained}": browser or supplied`)
  const sweep = await openSweep(db, sweepId)
  const entry = await checklistEntry(db, sweepId, place)
  const read = await textOfFile(file, bytes)
  return storeDocument(db, sweep, entry, { url, ...read, title: title ?? read.title, obtained })
}

/** A Document with its text, to read it for Mentions. */
export async function documentText(db, documentId) {
  const document = await one(
    db,
    `SELECT id, url, title, document_type AS type, obtained, fetched_at, text FROM sou_documents WHERE id = $1`,
    [documentId]
  )
  if (!document) throw new Error(`No Document ${documentId}`)
  return document
}

// ============================================================================
// Report
// ============================================================================

/**
 * The story of a Sweep, read from its rows and its log: which Entity and root
 * Category, who started it, whether it is open or who approved it; its
 * Checklist, each entry with its outcome and the Documents collected under it;
 * how many of those were new, changed or unchanged; and every line the store
 * logged, oldest first. It reads the same after an interruption: the log stops
 * where the Sweep stopped.
 * @returns {{ sweep, checklist, documents: { new, changed, unchanged },
 *   log: { at, action, message, detail }[] }}
 */
export async function sweepReport(db, sweepId) {
  const counts = await all(
    db,
    `SELECT l.change, count(*)::int AS count FROM inventory_checklist_entry_documents l
     JOIN inventory_checklist_entries e ON e.id = l.checklist_entry_id WHERE e.sweep_id = $1 GROUP BY 1`,
    [sweepId]
  )
  return {
    sweep: await sweepById(db, sweepId),
    checklist: await sweepChecklist(db, sweepId),
    documents: Object.fromEntries(DOCUMENT_CHANGES.map((c) => [c, counts.find((r) => r.change === c)?.count ?? 0])),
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
