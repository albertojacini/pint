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
import { UUID, one, all, update, insert, defined, inTransaction, inATransaction } from '../db/sql.mjs'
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
 * also how an interrupted Sweep is resumed. Refused while a Pass of
 * Enrichment of the same Entity and root is open: it is describing the records.
 * @param {{ entity: string, category: string, by: string }} options
 *   entity: id, slug or name. category: id, key or title of a root Category.
 *   by: who is asking, a person's name or the name of the skill or agent.
 * @returns the Sweep, with its `entity`, its `category` and `open`.
 */
export async function startSweep(db, { entity, category, by }) {
  const e = await findEntity(db, entity)
  const c = await findCategory(db, category)
  if (c.parent_id) throw new Error(`"${c.title}" is not a root Category: a Sweep covers one root Category and everything beneath it`)
  // The records stay put while Enrichment describes them (enrichment/store.mjs, startPass).
  const pass = await one(db, `SELECT id FROM enrichment_passes WHERE entity_id = $1 AND category_id = $2 AND approved_at IS NULL`, [e.id, c.id])
  if (pass) throw new Error(`A Pass of ${e.name}, ${c.title} is open (${pass.id}): approve it before a Sweep changes its records`)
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
 * Close a Sweep: the user has decided on what it proposed. Refused while an
 * entry of its Checklist has no outcome, one of its Edits is pending or
 * approved and not applied, or a Candidate it recorded or changed is judged
 * a Provision or an Initiative, has no record and waits for nothing (as after
 * a refused create whose Verdict was not re-recorded: a later Sweep would
 * propose it again). An
 * approved Sweep takes no more work; asking for its Entity and root Category
 * again starts a new one.
 * @param {{ sweepId: string, by: string }} options  by: who approved.
 * @returns the Sweep, no longer open.
 */
export async function approveSweep(db, { sweepId, by }) {
  const sweep = await sweepById(db, sweepId)
  if (!sweep.open) throw new Error(`Sweep ${sweepId} is already approved, by ${sweep.approved_by}`)
  const notDone = await all(db, `SELECT place FROM inventory_checklist_entries WHERE sweep_id = $1 AND outcome IS NULL ORDER BY created_at`, [sweepId])
  if (notDone.length) throw new Error(`Sweep ${sweepId} has Checklist entries with no outcome: ${notDone.map((e) => e.place).join('; ')}`)
  const { pending, unapplied } = await one(
    db,
    `SELECT count(*) FILTER (WHERE state = 'pending')::int AS pending, count(*) FILTER (WHERE state = 'approved')::int AS unapplied
     FROM research_edits WHERE sweep_id = $1`,
    [sweepId]
  )
  if (pending) throw new Error(`Sweep ${sweepId} has ${pending} pending Edit${pending === 1 ? '' : 's'}: approve or reject them first`)
  if (unapplied) throw new Error(`Sweep ${sweepId} has ${unapplied} approved Edit${unapplied === 1 ? '' : 's'} not applied: apply them first`)
  const unmade = await all(
    db,
    `SELECT c.key, c.verdict FROM inventory_candidates c
     WHERE c.id IN (SELECT (detail->>'candidate_id')::uuid FROM inventory_sweep_log WHERE sweep_id = $1 AND action LIKE 'candidate.%')
       AND ((c.verdict = 'provision' AND c.provision_id IS NULL) OR (c.verdict = 'initiative' AND c.initiative_id IS NULL))
       AND c.waiting_for IS NULL
     ORDER BY c.key`,
    [sweepId]
  )
  if (unmade.length) {
    throw new Error(
      `Sweep ${sweepId} judged ${unmade.map((c) => `"${c.key}" ${c.verdict === 'provision' ? 'a Provision' : 'an Initiative'}`).join(', ')} and left ${
        unmade.length === 1 ? 'it' : 'them'
      } with no record: propose the create, re-record the Verdict the user gave (a refused create is a correction), or record what it waits for`
    )
  }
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

// How much of Document d has been read for the root of Sweep s, by any Sweep:
// 'whole' (by a Sweep of any root), 'category' (by a Sweep of this root, for
// it only), or null: still to read. Read from the log (document.read).
const READ = `
  CASE WHEN EXISTS (SELECT 1 FROM inventory_sweep_log r
                    WHERE r.action = 'document.read' AND r.detail->>'document_id' = d.id::text AND r.detail->>'scope' = 'whole')
       THEN 'whole'
       WHEN EXISTS (SELECT 1 FROM inventory_sweep_log r JOIN inventory_sweeps rs ON rs.id = r.sweep_id
                    WHERE r.action = 'document.read' AND r.detail->>'document_id' = d.id::text AND r.detail->>'scope' = 'category'
                      AND rs.category_id = s.category_id)
       THEN 'category' END`

/**
 * A Sweep's Checklist, in the order the entries were added, each with the
 * Documents collected under it in the order collected, without their text:
 * what collecting found (`change`), how each was obtained, its Publisher and
 * whether that is the Sweep's Entity itself (`own`), and how much of it has
 * been read for the Sweep's root (`read`: whole, category, or null; see
 * markDocumentRead).
 */
export function sweepChecklist(db, sweepId) {
  return all(
    db,
    `SELECT e.id, e.place, e.url, e.outcome, e.reason,
            COALESCE(
              (SELECT jsonb_agg(jsonb_build_object(
                        'id', d.id, 'url', d.url, 'title', d.title, 'type', d.document_type, 'obtained', d.obtained,
                        'fetched_at', d.fetched_at, 'change', l.change,
                        'publisher', p.name, 'own', p.entity_id IS NOT DISTINCT FROM s.entity_id,
                        'read', ${READ})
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

/**
 * Where earlier Sweeps of an Entity looked, of every root Category: what a
 * new Sweep's Checklist starts from, besides the advice for its type of
 * Entity. One row per place name, by name.
 * @param {{ entity: string }} options  entity: id, slug or name.
 * @returns {{ place, url,
 *   sweeps: { sweep_id, category, outcome, reason, at }[]  each Sweep that had
 *     it on its Checklist, latest first; category: the Sweep's root key;
 *   documents: string[]  the addresses collected under it, by any of them }[]}
 *   url: the latest address given for the place.
 */
export async function earlierPlaces(db, { entity }) {
  const e = await findEntity(db, entity)
  return all(
      db,
      `SELECT e.place,
              (array_agg(e.url ORDER BY e.created_at DESC) FILTER (WHERE e.url IS NOT NULL))[1] AS url,
              jsonb_agg(jsonb_build_object('sweep_id', s.id, 'category', c.key, 'outcome', e.outcome,
                                           'reason', e.reason, 'at', e.created_at) ORDER BY e.created_at DESC) AS sweeps,
              COALESCE((SELECT jsonb_agg(DISTINCT d.url) FROM inventory_checklist_entry_documents l
                        JOIN inventory_checklist_entries e2 ON e2.id = l.checklist_entry_id
                        JOIN inventory_sweeps s2 ON s2.id = e2.sweep_id
                        JOIN sou_documents d ON d.id = l.document_id
                        WHERE s2.entity_id = $1 AND e2.place = e.place), '[]'::jsonb) AS documents
       FROM inventory_checklist_entries e
       JOIN inventory_sweeps s ON s.id = e.sweep_id
       JOIN tax_categories c ON c.id = s.category_id
       WHERE s.entity_id = $1
       GROUP BY e.place ORDER BY e.place`,
      [e.id]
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

/**
 * Declare a site the Sweep's Entity's own: every Document on its host, or
 * under it (a subdomain), already stored or to come, is then the Entity's own,
 * and any other is outside. Without it every Document is outside, and an
 * announced Initiative is never refused. The host joins the Publisher that
 * already has it, else the Entity's Publisher, else a new Publisher named
 * after the Entity; a Publisher made for an address under the host before it
 * was declared becomes the Entity's too. Declaring a site again writes
 * nothing; a site another Entity declared is refused.
 * @param {{ sweepId: string, host?: string, url?: string }} options
 *   host, or an address on the site ("www." is dropped).
 * @returns {{ host, publisher: { id, name, hosts }, changed: boolean }}
 */
export async function declareOwnSite(db, { sweepId, host, url }) {
  const sweep = await openSweep(db, sweepId)
  if (!host && !url) throw new Error('Name the site: host or url')
  host = hostOf(url ?? `https://${host}`)
  const entity = sweep.entity
  return inTransaction(db, async () => {
    const holder = await one(db, `SELECT id, name, hosts, entity_id FROM sou_publishers WHERE $1 = ANY(hosts)`, [host])
    if (holder?.entity_id && holder.entity_id !== entity.id) {
      const other = await findEntity(db, holder.entity_id)
      throw new Error(`${host} is ${other.name}'s own site (Publisher ${holder.name}), not ${entity.name}'s`)
    }
    let publisher = holder
    let changed = false
    if (holder && !holder.entity_id) {
      publisher = await update(db, 'sou_publishers', holder.id, { entity_id: entity.id, updated_at: new Date() })
      changed = true
    } else if (!holder) {
      const own = await one(db, `SELECT id FROM sou_publishers WHERE entity_id = $1 ORDER BY created_at LIMIT 1`, [entity.id])
      publisher = own
        ? await one(db, `UPDATE sou_publishers SET hosts = hosts || $2::text, updated_at = now() WHERE id = $1 RETURNING *`, [own.id, host])
        : await insert(db, 'sou_publishers', { name: entity.name, url: `https://${host}`, publisher_type: 'official', hosts: [host], entity_id: entity.id })
      changed = true
    }
    // Publishers made for an address under the host before it was declared.
    const under = await all(
      db,
      `UPDATE sou_publishers SET entity_id = $1, updated_at = now()
       WHERE entity_id IS NULL AND cardinality(hosts) > 0
         AND NOT EXISTS (SELECT 1 FROM unnest(hosts) h WHERE h NOT LIKE '%.' || $2) RETURNING id`,
      [entity.id, host]
    )
    if (changed || under.length) {
      await log(db, sweepId, 'site.own', `${host} declared ${entity.name}'s own site`, { host, publisher_id: publisher.id, entity_id: entity.id })
    }
    return { host, publisher: { id: publisher.id, name: publisher.name, hosts: publisher.hosts }, changed: changed || under.length > 0 }
  })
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
 * is supplied (supplyDocument). Refused inside a caller's transaction, whose
 * rollback would take the failure's log line with it.
 * @param {{ sweepId: string, place: string, url: string, offline?: boolean }} options
 *   place: the Checklist entry it is collected under.
 *   offline: fetch nothing; serve the address's last stored Document, and
 *   refuse an address with none. For the evaluation.
 * @returns the Document without its text: its `publisher`, whether it is the
 *   Sweep's Entity's `own`, how it was `obtained`, and `change`: new, changed
 *   or unchanged.
 */
export async function collectDocument(db, { sweepId, place, url, offline = false }) {
  if (inATransaction(db)) throw new Error('Collect a Document outside any transaction: a failed fetch is logged, and a rollback would lose the line')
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
// Mentions
// ============================================================================

// A Document the Sweep collected under its Checklist, refused otherwise.
async function collectedBy(db, sweepId, documentId) {
  const document = await one(
    db,
    `SELECT d.id, d.url FROM inventory_checklist_entry_documents l
     JOIN inventory_checklist_entries e ON e.id = l.checklist_entry_id
     JOIN sou_documents d ON d.id = l.document_id
     WHERE e.sweep_id = $1 AND l.document_id = $2 LIMIT 1`,
    [sweepId, documentId]
  )
  if (!document) throw new Error(`Document ${documentId} was not collected by Sweep ${sweepId}: collect it under a Checklist entry first`)
  return document
}

export const READ_SCOPES = ['whole', 'category']

/**
 * Say that a Document the Sweep collected has been read for Mentions, and how
 * much of it: `whole`, so no later Sweep of any root reads it again, or
 * `category`, a large Document read for the Sweep's root only, so only later
 * Sweeps of that root skip it. A changed page is a new Document, read afresh.
 * Saying it again changes nothing.
 * @param {{ sweepId: string, documentId: string, scope: 'whole'|'category' }} options
 * @returns {{ document_id, url, read }}  read: as sweepChecklist gives it.
 */
export async function markDocumentRead(db, { sweepId, documentId, scope }) {
  const sweep = await openSweep(db, sweepId)
  if (!READ_SCOPES.includes(scope)) throw new Error(`Read "${scope}": whole or category`)
  const document = await collectedBy(db, sweepId, documentId)
  const said = await one(
    db,
    `SELECT 1 FROM inventory_sweep_log WHERE sweep_id = $1 AND action = 'document.read'
     AND detail->>'document_id' = $2 AND detail->>'scope' = $3`,
    [sweepId, documentId, scope]
  )
  if (!said) {
    const how = scope === 'whole' ? 'whole' : `for ${sweep.category.title} only`
    await log(db, sweepId, 'document.read', `Read ${document.url} ${how}`, { document_id: documentId, url: document.url, scope })
  }
  const read = (await sweepChecklist(db, sweepId)).flatMap((e) => e.documents).find((d) => d.id === documentId).read
  return { document_id: documentId, url: document.url, read }
}

/**
 * The Documents a Sweep collected that are still to read for its root: new
 * ones, and changed pages (a new Document each). One read before, whole by
 * any Sweep or for this root by a Sweep of it, is not offered again: its
 * Mentions are stored. What the Read step works through.
 * @returns {{ id, url, title, type, change, place }[]}  in the order collected.
 */
export async function unreadDocuments(db, sweepId) {
  return (await sweepChecklist(db, sweepId))
    .flatMap((e) => e.documents.map((d) => ({ ...d, place: e.place })))
    .filter((d, i, all) => d.read === null && all.findIndex((o) => o.id === d.id) === i)
    .map(({ id, url, title, type, change, place }) => ({ id, url, title, type, change, place }))
}

const MENTIONS = `SELECT id, document_id, wording, context FROM inventory_mentions WHERE document_id = $1 ORDER BY created_at, id`

/**
 * Record what a Document names: one Mention per wording, kept as found. A
 * Mention has no kind: what the thing is, is decided on its Candidates. A
 * wording already recorded for the Document is left as it was, context
 * included; a Mention is never changed.
 * @param {{ sweepId: string, documentId: string, mentions: { wording: string, context?: string }[] }} options
 *   documentId: a Document the Sweep collected under its Checklist.
 *   wording: the exact words the Document uses for the thing.
 *   context: where it stands, at most one sentence around it.
 * @returns all the Document's Mentions, in the order recorded.
 */
export async function recordMentions(db, { sweepId, documentId, mentions }) {
  await openSweep(db, sweepId)
  await collectedBy(db, sweepId, documentId)
  return inTransaction(db, async () => {
    const added = []
    for (const { wording, context } of mentions) {
      if (!wording?.trim()) throw new Error('A Mention needs its wording')
      const row = await one(
        db,
        `INSERT INTO inventory_mentions (document_id, wording, context) VALUES ($1, $2, $3)
         ON CONFLICT (document_id, wording) DO NOTHING RETURNING id`,
        [documentId, wording, context ?? null]
      )
      if (row) added.push(wording)
    }
    if (added.length) {
      const { url } = await one(db, `SELECT url FROM sou_documents WHERE id = $1`, [documentId])
      await log(db, sweepId, 'mentions.recorded', `${added.length} Mention${added.length === 1 ? '' : 's'} in ${url}: ${added.join('; ')}`, {
        document_id: documentId,
        count: added.length,
      })
    }
    return all(db, MENTIONS, [documentId])
  })
}

/**
 * What Resolution has left to do in a Sweep: the Mentions in the Documents
 * the Sweep collected that no Candidate holds yet. Every Mention ends on a
 * Candidate, rejected ones included.
 * @returns {{ id, wording, context, document_id, url }[]}  by Document, in the
 *   order recorded.
 */
export function openMentions(db, sweepId) {
  return all(
    db,
    `SELECT m.id, m.wording, m.context, m.document_id, d.url FROM inventory_mentions m
     JOIN sou_documents d ON d.id = m.document_id
     WHERE m.document_id IN (SELECT l.document_id FROM inventory_checklist_entry_documents l
                             JOIN inventory_checklist_entries e ON e.id = l.checklist_entry_id WHERE e.sweep_id = $1)
       AND NOT EXISTS (SELECT 1 FROM inventory_candidate_mentions cm WHERE cm.mention_id = m.id)
     ORDER BY d.url, m.created_at, m.id`,
    [sweepId]
  )
}

// ============================================================================
// Candidates
// ============================================================================

export const VERDICTS = ['provision', 'initiative', 'neither', 'other-entity']
export const WAITING_FOR = ['first-look', 'document', 'answer']

// The statuses a record of each kind can have: the scripts' copy of
// PROVISION_STATUSES and INITIATIVE_STATUSES in app/src/lib/domain/government.ts.
export const STATUSES = {
  provision: ['planned', 'active', 'suspended', 'ended'],
  initiative: ['announced', 'planned', 'in_progress', 'delivered', 'dropped'],
}

// A Verdict that gets a record -> the table the record is in, and the column
// that points at the record, on a Candidate and in gov_record_documents.
export const RECORD_OF = {
  provision: { table: 'gov_provisions', link: 'provision_id' },
  initiative: { table: 'gov_initiatives', link: 'initiative_id' },
}

// The table a record is in -> its kind, as a Candidate's Verdict and a polymorphic type.
export const KIND_OF = { gov_provisions: 'provision', gov_initiatives: 'initiative' }

// gov_provisions.tagline takes at most 100 characters; an Initiative's is held to the same line.
export const TAGLINE_MAX = 100

// The fields of a Candidate a caller sets, besides its key, Category and Mentions.
const CANDIDATE_FIELDS = [
  'title',
  'names',
  'verdict',
  'reason',
  'other_entity',
  'waiting_for',
  'waiting_on',
  'tagline',
  'status',
  'first_named_on',
  'parent_key',
  'external_ids',
]

const CANDIDATE = `
  SELECT c.id, c.key, c.title, c.names, c.verdict, c.reason, c.other_entity, c.waiting_for, c.waiting_on,
         c.tagline, c.status, c.first_named_on, c.parent_key, c.external_ids, c.provision_id, c.initiative_id,
         jsonb_build_object('id', k.id, 'key', k.key, 'title', k.title) AS category,
         COALESCE(
           (SELECT jsonb_agg(jsonb_build_object('id', m.id, 'wording', m.wording, 'context', m.context,
                                                'document_id', d.id, 'url', d.url,
                                                'own', p.entity_id IS NOT DISTINCT FROM c.entity_id) ORDER BY m.created_at, m.id)
            FROM inventory_candidate_mentions cm
            JOIN inventory_mentions m ON m.id = cm.mention_id
            JOIN sou_documents d ON d.id = m.document_id
            JOIN sou_publishers p ON p.id = d.publisher_id
            WHERE cm.candidate_id = c.id),
           '[]'::jsonb) AS mentions
  FROM inventory_candidates c JOIN tax_categories k ON k.id = c.category_id`

// What a Candidate must say for itself, beyond what the table checks.
function checkCandidate(c) {
  const where = `Candidate "${c.key}"`
  if (c.verdict && !VERDICTS.includes(c.verdict)) throw new Error(`${where}: verdict "${c.verdict}" is not one of ${VERDICTS.join(', ')}`)
  if (c.waiting_for && !WAITING_FOR.includes(c.waiting_for)) {
    throw new Error(`${where}: waiting_for "${c.waiting_for}" is not one of ${WAITING_FOR.join(', ')}`)
  }
  if (!c.verdict && !c.waiting_for) {
    throw new Error(`${where} has no Verdict and does not say what it waits for (waiting_for: ${WAITING_FOR.join(', ')})`)
  }
  if (c.verdict && !c.reason?.trim()) throw new Error(`${where}: a Verdict needs its reason, in one line`)
  if (c.verdict === 'other-entity' && !c.other_entity?.trim()) throw new Error(`${where}: another Entity's, so name it in other_entity`)
  if (c.waiting_for === 'document' && !c.waiting_on?.trim()) throw new Error(`${where} waits for a Document: name the place in waiting_on`)
  if (c.waiting_for === 'answer' && !c.waiting_on?.trim()) throw new Error(`${where} waits for an answer: put the question in waiting_on`)
  if (c.tagline && c.tagline.length > TAGLINE_MAX) throw new Error(`${where}: tagline of ${c.tagline.length} characters, over ${TAGLINE_MAX}`)
  if (c.parent_key && c.verdict === 'initiative') throw new Error(`${where}: only a Provision has a parent`)
  const statuses = STATUSES[c.verdict]
  if (c.status && !statuses) throw new Error(`${where}: a status is only on a Candidate judged a Provision or an Initiative, not ${c.verdict ?? 'one with no Verdict'}`)
  if (c.status && !statuses.includes(c.status)) {
    throw new Error(`${where}: status "${c.status}" is not one a ${c.verdict} can have (${statuses.join(', ')})`)
  }
}

/**
 * An announced Initiative is recorded only when it is discussed on its own
 * outside the government's pages: one of its Candidates' Mentions must be in
 * a Document whose Publisher is not the Entity. Checked here on a Candidate,
 * and in research/edits.mjs when an Edit gives a record that status. Throws.
 * @param {{ kind: 'provision'|'initiative', status?: string, candidateIds: string[],
 *           entityId: string, what: string }} options  what: names the thing in the error.
 */
export async function checkAnnounced(db, { kind, status, candidateIds, entityId, what }) {
  if (kind !== 'initiative' || status !== 'announced') return
  const outside = await one(
    db,
    `SELECT 1 FROM inventory_candidate_mentions cm
     JOIN inventory_mentions m ON m.id = cm.mention_id
     JOIN sou_documents d ON d.id = m.document_id
     JOIN sou_publishers p ON p.id = d.publisher_id
     WHERE cm.candidate_id = ANY($1::uuid[]) AND p.entity_id IS DISTINCT FROM $2 LIMIT 1`,
    [candidateIds, entityId]
  )
  if (!outside) throw new Error(`${what}: an announced Initiative needs a Mention from a Document published outside the Entity's own sites`)
}

const candidateById = (db, id) => one(db, `${CANDIDATE} WHERE c.id = $1`, [id])

// What reopens a Verdict already given, checked: { document } a Document this
// Sweep collected new or changed, or { user } what the user said. Anything
// else, or nothing, is refused: re-running a Sweep does not reshuffle the
// inventory. @returns the reopening, for the log.
async function checkReopening(db, sweepId, key, before, after, reopen) {
  const where = `Candidate "${key}": its Verdict is ${before}; giving it ${after}`
  const how = 'reopen it with { "document": <id of a Document this Sweep found new or changed> } or { "user": "<what the user said>" }'
  if (reopen?.user !== undefined) {
    if (!reopen.user?.trim()) throw new Error(`${where} needs the user's words: ${how}`)
    return { user: reopen.user }
  }
  if (!reopen?.document) throw new Error(`${where} reopens it: ${how}`)
  await collectedBy(db, sweepId, reopen.document)
  const fresh = await one(
    db,
    `SELECT 1 FROM inventory_checklist_entry_documents l JOIN inventory_checklist_entries e ON e.id = l.checklist_entry_id
     WHERE e.sweep_id = $1 AND l.document_id = $2 AND l.change IN ('new', 'changed')`,
    [sweepId, reopen.document]
  )
  if (!fresh) throw new Error(`${where}: Document ${reopen.document} is unchanged since an earlier Sweep, so it cannot reopen it; ${how}`)
  return { document: reopen.document }
}

// One line for the log: where a Candidate stands.
const standing = (c) =>
  [c.verdict && `${c.verdict}: ${c.reason}`, c.waiting_for && `waiting for ${c.waiting_for}${c.waiting_on ? `: ${c.waiting_on}` : ''}`]
    .filter(Boolean)
    .join('; ')

/**
 * Create or update Candidates of the Sweep's Entity, matched by key. A field
 * left out keeps its stored value; the key never changes. A Verdict given
 * without saying what the Candidate waits for ends the wait. Recording a
 * Candidate exactly as stored writes nothing.
 *
 * A Candidate whose Category is under another root than the Sweep's is kept
 * for that root's Sweep: it can be recorded waiting (first-look), never given
 * a Verdict here.
 *
 * A Verdict already given is changed only when the Candidate says what
 * reopens it (`reopen`), and the log line says which; otherwise it is
 * refused, so repeating a Sweep never reshuffles the inventory.
 *
 * An Initiative with status `announced` is refused unless one of its Mentions
 * is in a Document published outside the Entity's own sites. When a Mention
 * is attached to a Candidate that already has its record, the Mention's
 * Document becomes one of the record's sources (linkRecordDocuments).
 * @param {{ sweepId: string, candidates: object[] }} options
 *   Each: { key, title, category, names?, verdict?, reason?, other_entity?,
 *   waiting_for?, waiting_on?, tagline?, status?, first_named_on?,
 *   parent_key?, external_ids?, mentions?, reopen? }
 *   category: id, key or title, down to the leaf; with title, required on a new Candidate.
 *   verdict: provision | initiative | neither | other-entity, with reason in
 *   one line; other-entity names the Entity in other_entity.
 *   waiting_for: first-look | document (waiting_on: the place) | answer
 *   (waiting_on: the question).
 *   external_ids: { scheme: id }, e.g. { "cup": "B41E..." }.
 *   mentions: ids of Mentions behind it, added to those already there.
 *   reopen: required to change a Verdict already given: { document: id } a
 *   Document this Sweep collected new or changed that shows the facts
 *   changed, or { user: "what the user said" }.
 *   status: of a Provision, planned | active | suspended | ended; of an
 *   Initiative, announced | planned | in_progress | delivered | dropped. Only
 *   when a Document read states it; refused on any other Verdict, and dropped
 *   when the Verdict changes to one.
 * @returns the Candidates as stored, in the order given, as `findCandidates`.
 */
export async function recordCandidates(db, { sweepId, candidates }) {
  const sweep = await openSweep(db, sweepId)
  return inTransaction(db, async () => {
    const stored = []
    for (const input of candidates) {
      if (!input.key?.trim()) throw new Error('A Candidate needs a key')
      const before = await one(db, `SELECT * FROM inventory_candidates WHERE entity_id = $1 AND key = $2`, [sweep.entity.id, input.key])
      if (!before && (!input.title || !input.category)) throw new Error(`Candidate "${input.key}" is new: it needs a title and a category`)
      const fields = defined(Object.fromEntries(CANDIDATE_FIELDS.map((f) => [f, input[f]])))
      if (fields.verdict && input.waiting_for === undefined) Object.assign(fields, { waiting_for: null, waiting_on: null })
      // A status is a record's: a Verdict that gets none drops the one stored.
      if (fields.verdict && !STATUSES[fields.verdict] && input.status === undefined && before?.status) fields.status = null
      const category = await findCategory(db, input.category ?? before.category_id)
      fields.category_id = category.id
      checkCandidate({ ...before, ...fields, key: input.key })
      const reopened =
        before?.verdict && fields.verdict && fields.verdict !== before.verdict
          ? await checkReopening(db, sweepId, input.key, before.verdict, fields.verdict, input.reopen)
          : null
      if (fields.verdict && category.root_id !== sweep.category.id) {
        const root = await findCategory(db, category.root_id)
        throw new Error(
          `Candidate "${input.key}" is under ${root.title}, not ${sweep.category.title}: record it waiting for a first-look and leave its Verdict to the Sweep of ${root.title}`
        )
      }
      const changed = before && Object.keys(fields).filter((f) => JSON.stringify(normal(before[f])) !== JSON.stringify(normal(fields[f])))
      let row = before
      if (!before) row = await insert(db, 'inventory_candidates', { ...fields, entity_id: sweep.entity.id, key: input.key })
      else if (changed.length) row = await update(db, 'inventory_candidates', before.id, { ...pick(fields, changed), updated_at: new Date() })
      const linked = []
      for (const mentionId of input.mentions ?? []) {
        const added = await one(
          db,
          `INSERT INTO inventory_candidate_mentions (candidate_id, mention_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING mention_id`,
          [row.id, mentionId]
        )
        if (added) linked.push(mentionId)
      }
      await checkAnnounced(db, { kind: row.verdict, status: row.status, candidateIds: [row.id], entityId: row.entity_id, what: `Candidate "${row.key}"` })
      if (!before || changed.length || linked.length) {
        const by = reopened && (reopened.user ? `the user: ${reopened.user}` : `Document ${reopened.document}`)
        await log(db, sweepId, before ? 'candidate.changed' : 'candidate.recorded', `${row.title} (${row.key}): ${standing(row)}${by ? `; reopened by ${by}` : ''}`, {
          candidate_id: row.id,
          key: row.key,
          changed: before ? changed : null,
          mentions: linked,
          ...(reopened && { reopened }),
        })
      }
      // An accepted Candidate with a record: its new Mentions' Documents are the record's sources.
      if (linked.length) await linkRecordDocuments(db, row.id, sweepId)
      stored.push(await candidateById(db, row.id))
    }
    return stored
  })
}

/**
 * Link an accepted Candidate's record to every Document its Mentions are in:
 * the record's sources (gov_record_documents). Evidence, not a claim, so
 * written here directly and not through an Edit. A Candidate with no record
 * links nothing; a link already there is left as it is.
 * @param {string} candidateId
 * @param {string} [sweepId]  the Sweep to log the new links in, when one asks.
 * @returns the number of links added.
 */
export async function linkRecordDocuments(db, candidateId, sweepId) {
  const c = await one(db, `SELECT id, key, title, verdict, provision_id, initiative_id FROM inventory_candidates WHERE id = $1`, [candidateId])
  const column = RECORD_OF[c.verdict]?.link
  const recordId = column && c[column]
  if (!recordId) return 0
  const documents = await all(
    db,
    `SELECT DISTINCT m.document_id FROM inventory_candidate_mentions cm JOIN inventory_mentions m ON m.id = cm.mention_id WHERE cm.candidate_id = $1`,
    [candidateId]
  )
  const added = await linkSources(db, c.verdict, recordId, documents.map((d) => d.document_id))
  if (sweepId && added.length) {
    await log(db, sweepId, 'record.sources', `${c.title} (${c.key}): ${added.length} Document${added.length === 1 ? '' : 's'} linked as sources`, {
      candidate_id: c.id,
      [column]: recordId,
      documents: added,
    })
  }
  return added.length
}

/**
 * Link a record to Documents as its sources (gov_record_documents); a link
 * already there is left as it is. Here and for the Documents an applied Edit
 * names (research/edits.mjs).
 * @param {'provision'|'initiative'} kind
 * @returns the ids of the Documents newly linked.
 */
export async function linkSources(db, kind, recordId, documentIds) {
  const added = await all(
    db,
    `INSERT INTO gov_record_documents (${RECORD_OF[kind].link}, document_id) SELECT $1, unnest($2::uuid[])
     ON CONFLICT DO NOTHING RETURNING document_id`,
    [recordId, documentIds]
  )
  return added.map((d) => d.document_id)
}

// A stored or given value, comparable: a day as YYYY-MM-DD (pg reads a date
// as local midnight), an object with its keys sorted, absent as null.
function normal(v) {
  if (v instanceof Date) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`
  if (v && typeof v === 'object' && !Array.isArray(v)) return Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
  return v ?? null
}
const pick = (record, keys) => Object.fromEntries(keys.map((k) => [k, record[k]]))

/**
 * Candidates of an Entity, rejected ones included: what a new Mention is
 * matched against, what a Sweep of a root resolves, and what is waiting.
 * Filters add up.
 * @param {{ entity: string, key?: string, text?: string, externalId?: string,
 *           category?: string, waitingFor?: string }} options
 *   key: the one with that key. text: those whose title or one of whose
 *   names is that wording, ignoring case. externalId: those carrying that id,
 *   under any scheme. category: those under that Category (a root takes all
 *   beneath it, whichever Sweep recorded them). waitingFor: first-look |
 *   document | answer.
 * @returns each with its `category` and its `mentions` (wording, context,
 *   document_id, url, and `own`: whether its Document is the Entity's own), by title.
 */
export async function findCandidates(db, { entity, key, text, externalId, category, waitingFor }) {
  const e = await findEntity(db, entity)
  const where = ['c.entity_id = $1']
  const values = [e.id]
  // Adds a condition; every ? in it stands for the one value.
  const add = (sql, value) => where.push(sql.replaceAll('?', `$${values.push(value)}`))
  if (key) add('c.key = ?', key)
  if (text) add('(lower(c.title) = lower(?) OR EXISTS (SELECT 1 FROM unnest(c.names) name WHERE lower(name) = lower(?)))', text)
  if (externalId) add('EXISTS (SELECT 1 FROM jsonb_each_text(c.external_ids) x WHERE x.value = ?)', externalId)
  if (waitingFor) {
    if (!WAITING_FOR.includes(waitingFor)) throw new Error(`Waiting for "${waitingFor}": one of ${WAITING_FOR.join(', ')}`)
    add('c.waiting_for = ?', waitingFor)
  }
  if (category) {
    add(
      `c.category_id IN (WITH RECURSIVE down AS (SELECT id FROM tax_categories WHERE id = ?
                         UNION ALL SELECT t.id FROM tax_categories t JOIN down ON t.parent_id = down.id) SELECT id FROM down)`,
      (await findCategory(db, category)).id
    )
  }
  return all(db, `${CANDIDATE} WHERE ${where.join(' AND ')} ORDER BY c.title, c.key`, values)
}

// ============================================================================
// Report
// ============================================================================

/**
 * The story of a Sweep, read from its rows and its log: which Entity and root
 * Category, who started it, whether it is open or who approved it; its
 * Checklist, each entry with its outcome and the Documents collected under it;
 * how many of those were new, changed or unchanged; how many Mentions each
 * Document has; the Candidates under its root the Sweep recorded or changed,
 * judged or waiting and why, with their counts, and how many it left for
 * each other root's Sweep; what changed since the last Sweep of the root;
 * and every line the store logged, oldest first. It reads the same after an
 * interruption: the log stops where the Sweep stopped.
 * @returns {{ sweep, since (as sinceLastSweep), checklist,
 *   documents: { new, changed, unchanged },
 *   mentions: { document_id, url, title, mentions }[],
 *   candidates: object[] (as findCandidates, with `root`),
 *   first_look: { [root key]: n }  Candidates under other roots, left waiting,
 *   counts: { judged: { [verdict]: n }, waiting: { [waiting_for]: n } },
 *   log: { at, action, message, detail }[] }}
 */
export async function sweepReport(db, sweepId) {
  const sweep = await sweepById(db, sweepId)
  const changes = await all(
    db,
    `SELECT l.change, count(*)::int AS count FROM inventory_checklist_entry_documents l
     JOIN inventory_checklist_entries e ON e.id = l.checklist_entry_id WHERE e.sweep_id = $1 GROUP BY 1`,
    [sweepId]
  )
  // Each Document the Sweep collected, in the order first collected, with all its Mentions.
  const mentions = await all(
    db,
    `SELECT d.id AS document_id, d.url, d.title,
            (SELECT count(*)::int FROM inventory_mentions m WHERE m.document_id = d.id) AS mentions
     FROM sou_documents d JOIN (
       SELECT l.document_id, min(l.created_at) AS first FROM inventory_checklist_entry_documents l
       JOIN inventory_checklist_entries e ON e.id = l.checklist_entry_id WHERE e.sweep_id = $1 GROUP BY 1
     ) c ON c.document_id = d.id
     ORDER BY c.first, d.id`,
    [sweepId]
  )
  // The Candidates the Sweep recorded or changed, as its log names them: those
  // under its root, and how many it left for each other root's Sweep.
  const recorded = await sweepCandidates(db, sweepId)
  const candidates = recorded.filter((c) => c.root === sweep.category.key)
  const firstLook = {}
  for (const c of recorded.filter((c) => c.root !== sweep.category.key)) firstLook[c.root] = (firstLook[c.root] ?? 0) + 1
  const tally = (values, field) => Object.fromEntries(values.map((v) => [v, candidates.filter((c) => c[field] === v).length]))
  return {
    sweep,
    since: await sinceLastSweep(db, sweepId),
    checklist: await sweepChecklist(db, sweepId),
    documents: Object.fromEntries(DOCUMENT_CHANGES.map((c) => [c, changes.find((r) => r.change === c)?.count ?? 0])),
    mentions,
    candidates,
    first_look: firstLook,
    counts: { judged: tally(VERDICTS, 'verdict'), waiting: tally(WAITING_FOR, 'waiting_for') },
    log: await all(db, `SELECT at, action, message, detail FROM inventory_sweep_log WHERE sweep_id = $1 ORDER BY seq`, [sweepId]),
  }
}

// The Candidates a Sweep recorded or changed, as findCandidates, each with
// `root`: the key of the root Category it is under.
const sweepCandidates = (db, sweepId) =>
  all(
    db,
    `WITH RECURSIVE up AS (
       SELECT id AS start, id, parent_id FROM tax_categories
       UNION ALL SELECT up.start, t.id, t.parent_id FROM tax_categories t JOIN up ON t.id = up.parent_id
     ),
     roots AS (SELECT up.start, t.key FROM up JOIN tax_categories t ON t.id = up.id WHERE up.parent_id IS NULL),
     listed AS (${CANDIDATE})
     SELECT listed.*, roots.key AS root FROM listed JOIN roots ON roots.start = (listed.category->>'id')::uuid
     WHERE listed.id IN (SELECT (detail->>'candidate_id')::uuid FROM inventory_sweep_log WHERE sweep_id = $1 AND action LIKE 'candidate.%')
     ORDER BY listed.title, listed.key`,
    [sweepId]
  )

/**
 * What changed since the last Sweep of the same Entity and root, approved
 * before this one began. A Sweep writes only what changed in the world, so
 * this is what it wrote, set against the previous one, plus the records that
 * no current Document names. With no previous Sweep, everything is new.
 * @returns {{ previous: { id, approved_at } | null,
 *   places: { added: string[], dropped: string[] }  Checklist places this
 *     Sweep has that the previous had not, and the other way round (a place
 *     renamed shows in both);
 *   documents: { new, changed: { id, url, place }[], not_collected: string[] }
 *     not_collected: addresses the previous Sweep collected and this one did not;
 *   candidates: { recorded: object[], changed: { key, title, changed: string[] }[] }
 *     under the root; changed: fields of a Candidate this Sweep changed
 *     (a Mention added alone is not a change);
 *   edits: { id, operation, state, title }[]  this Sweep's, as proposed;
 *   no_longer_seen: as noLongerSeen }}
 */
export async function sinceLastSweep(db, sweepId) {
  const sweep = await sweepById(db, sweepId)
  const previous = await one(
    db,
    `SELECT id, approved_at FROM inventory_sweeps p
     WHERE p.entity_id = $1 AND p.category_id = $2 AND p.id <> $3 AND p.approved_at IS NOT NULL AND p.approved_at <= $4
     ORDER BY p.approved_at DESC LIMIT 1`,
    [sweep.entity.id, sweep.category.id, sweepId, sweep.created_at]
  )
  const placesOf = async (id) => (await all(db, `SELECT place FROM inventory_checklist_entries WHERE sweep_id = $1 ORDER BY place`, [id])).map((e) => e.place)
  const [now, then] = [await placesOf(sweepId), previous ? await placesOf(previous.id) : []]
  const collected = (id) =>
    all(
      db,
      `SELECT DISTINCT ON (d.id) d.id, d.url, l.change, e.place FROM inventory_checklist_entry_documents l
       JOIN inventory_checklist_entries e ON e.id = l.checklist_entry_id JOIN sou_documents d ON d.id = l.document_id
       WHERE e.sweep_id = $1 ORDER BY d.id, l.created_at`,
      [id]
    )
  const documents = await collected(sweepId)
  const urls = new Set(documents.map((d) => d.url))
  const ofChange = (change) => documents.filter((d) => d.change === change).map(({ id, url, place }) => ({ id, url, place }))
  const recorded = (await sweepCandidates(db, sweepId)).filter((c) => c.root === sweep.category.key)
  const lines = await all(
    db,
    `SELECT action, detail FROM inventory_sweep_log WHERE sweep_id = $1 AND action IN ('candidate.recorded', 'candidate.changed') ORDER BY seq`,
    [sweepId]
  )
  const fieldsChanged = new Map()
  for (const { detail } of lines.filter((l) => l.action === 'candidate.changed' && l.detail.changed?.length)) {
    fieldsChanged.set(detail.candidate_id, [...new Set([...(fieldsChanged.get(detail.candidate_id) ?? []), ...detail.changed])])
  }
  const isNew = new Set(lines.filter((l) => l.action === 'candidate.recorded').map((l) => l.detail.candidate_id))
  return {
    previous: previous ?? null,
    places: { added: now.filter((p) => !then.includes(p)), dropped: then.filter((p) => !now.includes(p)) },
    documents: {
      new: ofChange('new'),
      changed: ofChange('changed'),
      not_collected: previous ? [...new Set((await collected(previous.id)).map((d) => d.url))].filter((u) => !urls.has(u)).sort() : [],
    },
    candidates: {
      recorded: recorded.filter((c) => isNew.has(c.id)),
      changed: recorded.filter((c) => !isNew.has(c.id) && fieldsChanged.has(c.id)).map((c) => ({ key: c.key, title: c.title, changed: fieldsChanged.get(c.id) })),
    },
    edits: (
      await all(
        db,
        `SELECT e.id, e.operation, e.state, COALESCE(c.title, p.title, i.title, e.target_id::text) AS title FROM research_edits e
         LEFT JOIN inventory_candidates c ON c.id = e.candidate_id
         LEFT JOIN gov_provisions p ON p.id = e.target_id LEFT JOIN gov_initiatives i ON i.id = e.target_id
         WHERE e.sweep_id = $1 ORDER BY e.seq`,
        [sweepId]
      )
    ),
    no_longer_seen: await noLongerSeen(db, sweepId),
  }
}

/**
 * The records of the Sweep's Entity under its root that no current Document
 * names: no Mention of their Candidates is in the latest Document of its
 * address. Listed at approval, never an Edit: silence in a source deletes
 * nothing. An address not collected again keeps its last Document current,
 * so a place left unavailable silences nothing either.
 * @returns {{ table, id, title, slug, candidate: { key, title } }[]}  by title.
 */
export async function noLongerSeen(db, sweepId) {
  const sweep = await sweepById(db, sweepId)
  return all(
    db,
    `WITH RECURSIVE down AS (SELECT id FROM tax_categories WHERE id = $2
                             UNION ALL SELECT t.id FROM tax_categories t JOIN down ON t.parent_id = down.id),
     records AS (
       SELECT 'gov_provisions' AS "table", r.id, r.title, r.slug, c.id AS candidate_id, c.key, c.title AS candidate_title
       FROM inventory_candidates c JOIN gov_provisions r ON r.id = c.provision_id
       WHERE c.entity_id = $1 AND c.category_id IN (SELECT id FROM down)
       UNION ALL
       SELECT 'gov_initiatives', r.id, r.title, r.slug, c.id, c.key, c.title
       FROM inventory_candidates c JOIN gov_initiatives r ON r.id = c.initiative_id
       WHERE c.entity_id = $1 AND c.category_id IN (SELECT id FROM down)
     )
     SELECT "table", id, title, slug, jsonb_build_object('key', key, 'title', candidate_title) AS candidate FROM records r
     WHERE NOT EXISTS (
       SELECT 1 FROM inventory_candidates c2
       JOIN inventory_candidate_mentions cm ON cm.candidate_id = c2.id
       JOIN inventory_mentions m ON m.id = cm.mention_id
       JOIN sou_documents d ON d.id = m.document_id
       WHERE (c2.provision_id = r.id OR c2.initiative_id = r.id)
         AND d.id = (SELECT l.id FROM sou_documents l WHERE l.url = d.url AND l.content_hash IS NOT NULL
                     ORDER BY l.fetched_at DESC, l.created_at DESC LIMIT 1))
     ORDER BY title, key`,
    [sweep.entity.id, sweep.category.id]
  )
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
