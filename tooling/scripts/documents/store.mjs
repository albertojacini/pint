/**
 * Documents and their Publishers, shared by both pipelines: the Inventory
 * collects Documents under a Sweep's Checklist entries, Enrichment for a
 * Pass's Gaps. Each pipeline keeps its own link to what it collected and its
 * own log; what a Document is, and who published it, is decided here once.
 * Vocabulary: GLOSSARY.md (Document, Publisher). Fetching itself is in
 * fetch.mjs.
 *
 * Documents (sou_documents) and Publishers are written here directly, not
 * through Edits: a Document is evidence of what an address said, not a claim
 * Pint shows (docs/adr/0001-prod-is-the-source-of-truth.md).
 *
 * Every function takes `db`, a connected pg client (../db/target.mjs).
 */

import { createHash } from 'node:crypto'
import { one, all, update, insert, inTransaction } from '../db/sql.mjs'
import { fetchText, textOfFile } from './fetch.mjs'

export const DOCUMENT_CHANGES = ['new', 'changed', 'unchanged']
export const OBTAINED = ['fetched', 'browser', 'supplied']

// How far a Publisher is trusted, highest first. A Document on an Entity's
// own site is official whatever its Publisher row says.
export const TIERS = ['official', 'verified', 'unverified']

export const OFFLINE = 'Offline: only stored Documents are served'

// "www.comune.milano.it" -> "comune.milano.it"
export const hostOf = (url) => new URL(url).hostname.toLowerCase().replace(/^www\./, '')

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
 * Declare a site an Entity's own: every Document on its host, or under it (a
 * subdomain), already stored or to come, is then the Entity's own, and any
 * other is outside. The host joins the Publisher that already has it, else
 * the Entity's Publisher, else a new Publisher named after the Entity; a
 * Publisher made for an address under the host before it was declared
 * becomes the Entity's too. Declaring a site again writes nothing; a site
 * another Entity declared is refused.
 * @param {{ entity: { id, name }, host?: string, url?: string }} options
 *   host, or an address on the site ("www." is dropped).
 * @returns {{ host, publisher: { id, name, hosts }, changed: boolean }}
 */
export async function declareSite(db, { entity, host, url }) {
  if (!host && !url) throw new Error('Name the site: host or url')
  host = hostOf(url ?? `https://${host}`)
  return inTransaction(db, async () => {
    const holder = await one(db, `SELECT id, name, hosts, entity_id FROM sou_publishers WHERE $1 = ANY(hosts)`, [host])
    if (holder?.entity_id && holder.entity_id !== entity.id) {
      const other = await one(db, `SELECT name FROM gov_entities WHERE id = $1`, [holder.entity_id])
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
    return { host, publisher: { id: publisher.id, name: publisher.name, hosts: publisher.hosts }, changed: changed || under.length > 0 }
  })
}

/** The hosts an Entity has declared its own sites, in the order declared. */
export async function ownSites(db, entityId) {
  return (await all(db, `SELECT unnest(hosts) AS host FROM sou_publishers WHERE entity_id = $1 ORDER BY created_at`, [entityId])).map((r) => r.host)
}

/** The latest snapshot of an address, if any. */
const latestDocument = (db, url) =>
  one(db, `SELECT id, content_hash, obtained FROM sou_documents WHERE url = $1 AND content_hash IS NOT NULL ORDER BY fetched_at DESC, created_at DESC LIMIT 1`, [url])

/**
 * A Document without its text, as seen from an Entity: its `publisher`,
 * whether it is the Entity's `own`, and its `tier` (official for the
 * Entity's own sites, else its Publisher's reliability tier).
 * @param {string} [entityId]  the Entity it is seen from; without one, nothing is `own`.
 */
export async function describeDocument(db, documentId, entityId = null) {
  return (await describeDocuments(db, [documentId], entityId)).get(documentId)
}

/**
 * Several Documents, as describeDocument, in one query.
 * @returns {Map<string, object>} each Document by its id.
 */
export async function describeDocuments(db, documentIds, entityId = null) {
  const documents = await all(
    db,
    `SELECT d.id, d.url, d.title, d.document_type AS type, d.obtained, d.fetched_at, d.content_hash,
            jsonb_build_object('id', p.id, 'name', p.name) AS publisher,
            p.entity_id IS NOT NULL AND p.entity_id IS NOT DISTINCT FROM $2 AS own,
            CASE WHEN p.entity_id IS NOT NULL THEN 'official' ELSE COALESCE(p.reliability_tier, 'unverified') END AS tier
     FROM sou_documents d LEFT JOIN sou_publishers p ON p.id = d.publisher_id WHERE d.id = ANY($1::uuid[])`,
    [documentIds, entityId]
  )
  const byId = new Map(documents.map((d) => [d.id, d]))
  const missing = documentIds.find((id) => !byId.has(id))
  if (missing) throw new Error(`No Document ${missing}`)
  return byId
}

/**
 * Store the text of one address as obtained now. A Document is a snapshot:
 * when the extracted text is the address's last Document's, nothing is
 * stored and that Document is the one given back; a changed text is a new
 * Document and the last one stays. Two sessions storing the same address at
 * once take turns.
 * @returns {{ id, change: 'new'|'changed'|'unchanged', obtained }}
 */
async function storeText(db, { url, type, title, text, obtained }) {
  if (!text?.trim()) throw new Error(`No text for ${url}: an address that gives nothing is not a Document`)
  const hash = createHash('sha256').update(text).digest('hex')
  return inTransaction(db, async () => {
    await db.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [url])
    const latest = await latestDocument(db, url)
    if (latest?.content_hash === hash) return { id: latest.id, change: 'unchanged', obtained }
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
    return { id, change: latest ? 'changed' : 'new', obtained }
  })
}

/**
 * Fetch an address as a browser would and store its text as a Document (see
 * storeText for when nothing is stored). A fetch that fails stores nothing
 * and throws saying how the address answered: the caller logs it.
 * @param {{ url: string, offline?: boolean }} options
 *   offline: fetch nothing; give the address's last stored Document as
 *   unchanged, and refuse an address with none. For the evaluation.
 * @returns {{ id, change, obtained }}
 */
export async function fetchDocument(db, { url, offline = false }) {
  if (offline) {
    const latest = await latestDocument(db, url)
    if (!latest) throw new Error(`${OFFLINE}, and ${url} has none`)
    return { id: latest.id, change: 'unchanged', obtained: latest.obtained }
  }
  const page = await fetchText(url)
  return storeText(db, { url, ...page, obtained: 'fetched' })
}

/**
 * Store a page or file obtained another way as the Document of an address,
 * exactly as if it had been fetched: a page read through the user's browser,
 * or a file the user supplies when a fetch fails.
 * @param {{ url: string, file: string, bytes: Buffer, obtained?: 'browser'|'supplied', title?: string, offline?: boolean }} options
 *   url: the address the text is of. file: its name, whose extension says how
 *   to read it (.html, .pdf, anything else as text). offline: refused.
 * @returns {{ id, change, obtained }}
 */
export async function supplyDocument(db, { url, file, bytes, obtained = 'supplied', title, offline = false }) {
  if (offline) throw new Error(`${OFFLINE}: nothing is supplied`)
  if (!OBTAINED.includes(obtained) || obtained === 'fetched') throw new Error(`Obtained "${obtained}": browser or supplied`)
  const read = await textOfFile(file, bytes)
  return storeText(db, { url, ...read, title: title ?? read.title, obtained })
}

/** A Document with its text, to read it. */
export async function documentText(db, documentId) {
  const document = await one(
    db,
    `SELECT id, url, title, document_type AS type, obtained, fetched_at, text FROM sou_documents WHERE id = $1`,
    [documentId]
  )
  if (!document) throw new Error(`No Document ${documentId}`)
  return document
}

// Text as compared for a quote: one kind of space, apostrophe, quotation mark
// and dash, whatever the page used, so a quote copied from the page's text is
// found in it.
export const comparable = (s) =>
  s
    .normalize('NFC')
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()

/**
 * Whether a Document's text holds a quote, word for word (spaces, quotation
 * marks and dashes aside). Throws when it does not.
 */
export async function checkQuote(db, documentId, quote) {
  if (!quote?.trim()) throw new Error(`A value read in Document ${documentId} comes with its quote: the exact wording`)
  const { url, text } = await documentText(db, documentId)
  if (!text || !comparable(text).includes(comparable(quote))) throw new Error(`The quote is not in Document ${documentId} (${url}): "${quote}"`)
}
