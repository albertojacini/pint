/**
 * An Entity's own sites: a Document on one of them is the Entity's own, any
 * other is outside. Runs against the local database, seeded (`pnpm db:reset`);
 * no network. The file makes an Entity of its own, so it shares no Sweep with
 * the other files, and removes it and everything it wrote at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolveTarget, connect } from '../db/target.mjs'
import { insert, one, dryRun } from '../db/sql.mjs'
import { startSweep, addChecklistEntries, supplyDocument, recordMentions, recordCandidates, declareOwnSite, sweepChecklist, sweepReport } from './store.mjs'

const TAG = `t${randomUUID().slice(0, 8)}`
const BY = `test:${TAG}`
const HOST = `${TAG}.example.test`

let db
let entity
let n = 0

before(async () => {
  db = await connect(resolveTarget({ prod: false }))
  entity = await insert(db, 'gov_entities', { name: `Comune di ${TAG}`, slug: `comune-di-${TAG}`, language: 'it-IT', type: 'city' })
})

after(async () => {
  try {
    await db.query(`DELETE FROM inventory_sweeps WHERE started_by = $1`, [BY])
    await db.query(`DELETE FROM inventory_candidates WHERE entity_id = $1`, [entity.id])
    await db.query(`DELETE FROM sou_documents WHERE url LIKE $1`, [`https://%${HOST}/%`])
    await db.query(`DELETE FROM sou_publishers WHERE $1 = ANY(hosts) OR $2 = ANY(hosts)`, [HOST, `atti.${HOST}`])
    await db.query(`DELETE FROM gov_entities WHERE id = $1`, [entity.id])
  } finally {
    await db.end()
  }
})

const sweepOn = (category) => startSweep(db, { entity: entity.slug, category, by: BY })

async function collect(sweep, url, text = 'Il servizio Pedibus accompagna i bambini a scuola.') {
  await addChecklistEntries(db, { sweepId: sweep.id, entries: [{ place: 'Service catalogue' }] })
  return supplyDocument(db, { sweepId: sweep.id, place: 'Service catalogue', url, file: 'page.txt', bytes: Buffer.from(`${text} ${++n}`) })
}

test("a Document on a host no Entity has declared is outside; declared the Entity's own, it is the Entity's own", async () => {
  const sweep = await sweepOn('education')
  const document = await collect(sweep, `https://www.${HOST}/pedibus`)
  assert.equal(document.own, false)

  const declared = await declareOwnSite(db, { sweepId: sweep.id, url: `https://www.${HOST}/pedibus` })
  assert.equal(declared.host, HOST)
  assert.equal(declared.changed, true)

  const listed = (await sweepChecklist(db, sweep.id)).flatMap((e) => e.documents).find((d) => d.id === document.id)
  assert.equal(listed.own, true)
  // A subdomain of the host is the Entity's own as well.
  assert.equal((await collect(sweep, `https://atti.${HOST}/delibera-1`)).own, true)
})

test('an announced Initiative with Mentions only on the Entity\'s own site is refused once the site is declared', async () => {
  const sweep = await sweepOn('education')
  await declareOwnSite(db, { sweepId: sweep.id, host: HOST })
  const document = await collect(sweep, `https://${HOST}/nuova-scuola`, 'La nuova scuola di via Roma sarà pronta nel 2028.')
  const [mention] = await recordMentions(db, { sweepId: sweep.id, documentId: document.id, mentions: [{ wording: 'nuova scuola di via Roma' }] })
  await assert.rejects(
    recordCandidates(db, {
      sweepId: sweep.id,
      candidates: [
        { key: `${TAG}-nuova-scuola`, title: 'Nuova scuola di via Roma', category: 'education', verdict: 'initiative', reason: 'Named end state', status: 'announced', mentions: [mention.id] },
      ],
    }),
    /announced Initiative needs a Mention from a Document published outside/
  )
})

test('declaring a site again writes nothing; a site another Entity declared is refused', async () => {
  const sweep = await sweepOn('education')
  await declareOwnSite(db, { sweepId: sweep.id, host: HOST })
  const lines = async () => (await sweepReport(db, sweep.id)).log.filter((l) => l.action === 'site.own').length
  const before = await lines()
  const again = await declareOwnSite(db, { sweepId: sweep.id, host: `www.${HOST}` })
  assert.equal(again.changed, false)
  assert.equal(await lines(), before)
  await assert.rejects(declareOwnSite(db, { sweepId: sweep.id, host: 'comune.milano.it' }), /Comune di Milano's own/)
})

// The data migration that marks Milano's own site where only the seed did.
const MIGRATION = readFileSync(new URL('../../../supabase/migrations/20261215160000_comune_di_milano_own_site.sql', import.meta.url), 'utf8')
const milanoHost = () =>
  one(db, `SELECT p.name, p.hosts, e.slug FROM sou_publishers p LEFT JOIN gov_entities e ON e.id = p.entity_id WHERE 'comune.milano.it' = ANY(p.hosts)`)

test("the migration makes comune.milano.it Comune di Milano's own on a database where nothing declared it, and changes nothing twice", async () => {
  await dryRun(db, async () => {
    // As on prod: Milano's Publisher knows no host, and a fetch made a Publisher of the subdomain's own.
    await db.query(`UPDATE sou_publishers SET entity_id = NULL, hosts = '{}' WHERE 'comune.milano.it' = ANY(hosts)`)
    await insert(db, 'sou_publishers', { name: 'trasparenza.comune.milano.it', publisher_type: 'other', hosts: ['trasparenza.comune.milano.it'] })
    await db.query(MIGRATION)
    assert.deepEqual(await milanoHost(), { name: 'Comune di Milano', hosts: ['comune.milano.it'], slug: 'comune-di-milano' })
    const sub = await one(db, `SELECT e.slug FROM sou_publishers p JOIN gov_entities e ON e.id = p.entity_id WHERE 'trasparenza.comune.milano.it' = ANY(p.hosts)`)
    assert.equal(sub?.slug, 'comune-di-milano')
    await db.query(MIGRATION)
    const { n } = await one(db, `SELECT count(*)::int AS n FROM sou_publishers WHERE 'comune.milano.it' = ANY(hosts)`)
    assert.equal(n, 1)
  })
  // Where the seed declared it, nothing changes.
  const seeded = await milanoHost()
  await dryRun(db, async () => {
    await db.query(MIGRATION)
    assert.deepEqual(await milanoHost(), seeded)
  })
})
