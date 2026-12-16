/**
 * Icon Edits: checked against the vocabulary (app/src/lib/icons/vocabulary.mjs),
 * proposed with no Documents, warned about when two siblings would look the
 * same; and the precedent a new icon follows. Runs against the local
 * database, seeded (`pnpm db:reset`), on Entities made for the run and
 * removed at the end.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { proposeEdits, decideEdits, applyEdits } from '../research/edits.mjs'
import { iconPrecedents } from './store.mjs'
import { setUp, entity, provision, cleanUp } from './test-fixtures.mjs'

let ctx
before(async () => {
  ctx = await setUp()
})
after(() => cleanUp(ctx))

const proposeIcon = (record, icon, more = {}) =>
  proposeEdits(ctx.db, { by: ctx.by, edits: [{ operation: 'update', target_id: record.id, confidence: 0.8, payload: { icon }, ...more }] })

test('an icon from the vocabulary is proposed with no Documents, and applied sets it', async () => {
  const { db, tag, by } = ctx
  const e = await entity(db, tag)
  const p = await provision(db, e, { title: 'Rete ciclabile', category: 'cycling' })
  const icon = { mark: { glyph: 'Bike' } }
  const [edit] = await proposeIcon(p, icon)
  assert.deepEqual(edit.document_ids, [])
  assert.deepEqual(edit.warnings, [])
  await decideEdits(db, { ids: [edit.id], decision: 'approved', by })
  await applyEdits(db, { ids: [edit.id] })
  const { rows } = await db.query(`SELECT icon FROM gov_provisions WHERE id = $1`, [p.id])
  assert.deepEqual(rows[0].icon, icon)
})

test('an icon outside the vocabulary is refused', async () => {
  const { db, tag } = ctx
  const e = await entity(db, tag)
  const p = await provision(db, e, { title: 'Monopattini', category: 'shared-and-electric-mobility' })
  await assert.rejects(proposeIcon(p, { mark: { glyph: 'Unicorn' } }), /glyph "Unicorn" is not in the vocabulary/)
  await assert.rejects(proposeIcon(p, { mark: { glyph: 'Bike' }, badge: { glyph: 'Bike' } }), /badge/)
  await assert.rejects(proposeIcon(p, { mark: { glyph: 'Bike' }, badge: { glyph: 'Rocket' } }), /badge .* is not in the vocabulary/)
  await assert.rejects(proposeIcon(p, { logo: 'tfl' }), /logo "tfl" is not in the vocabulary/)
  await assert.rejects(proposeIcon(p, { mark: { glyph: 'Bike', text: 'B' } }), /a glyph or a text/)
  await assert.rejects(proposeIcon(p, { mark: { glyph: 'Bike' }, color: '#000' }), /color/)
  await assert.rejects(proposeIcon(p, { mark: { glyph: 'Bike' }, tone: 'red' }), /tone/)
  // A logo is the whole icon.
  await assert.rejects(proposeIcon(p, { logo: 'm1', badge: { text: 'P' } }), /logo/)
  assert.equal((await proposeIcon(p, { mark: { glyph: 'KickScooter' }, badge: { glyph: 'Smartphone' } })).length, 1)
})

test('text longer than 3 characters is refused, 4 allowed for a tax', async () => {
  const { db, tag } = ctx
  const e = await entity(db, tag)
  const zone = await provision(db, e, { title: 'Zone a traffico limitato', category: 'access-restrictions' })
  const tari = await provision(db, e, { title: 'TARI', category: 'taxes-and-fees' })
  await assert.rejects(proposeIcon(zone, { mark: { text: 'ZTLS' } }), /text "ZTLS" is 4 characters, over 3/)
  assert.equal((await proposeIcon(zone, { mark: { text: 'ZTL' } })).length, 1)
  assert.equal((await proposeIcon(tari, { mark: { text: 'TARI' } })).length, 1)
  await assert.rejects(proposeIcon(tari, { mark: { text: 'TARES' } }), /over 4/)
})

test('an icon on an Initiative is refused', async () => {
  const { db, tag } = ctx
  const e = await entity(db, tag)
  const { rows } = await db.query(`INSERT INTO gov_initiatives (entity_id, title, slug) VALUES ($1, 'Nuova linea', $2) RETURNING *`, [e.id, `${e.slug}-nuova-linea`])
  await assert.rejects(proposeIcon(rows[0], { mark: { glyph: 'TrainFront' } }), /icon/)
})

test('an update setting icon and another field still names its Documents', async () => {
  const { db, tag } = ctx
  const e = await entity(db, tag)
  const p = await provision(db, e, { title: 'Bike sharing', category: 'shared-and-electric-mobility' })
  await assert.rejects(
    proposeEdits(db, { by: ctx.by, edits: [{ operation: 'update', target_id: p.id, confidence: 0.8, payload: { icon: { mark: { glyph: 'Bike' } }, tagline: 'Bici' } }] }),
    /document_ids/
  )
})

test('two siblings that would share mark and badge give a warning, not a refusal', async () => {
  const { db, tag } = ctx
  const e = await entity(db, tag)
  await provision(db, e, { title: 'Parcheggi pubblici', category: 'parking', icon: { mark: { glyph: 'SquareParking' } } })
  const exchange = await provision(db, e, { title: 'Parcheggi di interscambio', category: 'parking' })
  const resident = await provision(db, e, { title: 'Parcheggi residenziali', category: 'parking' })

  const [clash] = await proposeIcon(exchange, { mark: { glyph: 'SquareParking' } })
  assert.equal(clash.warnings.length, 1)
  assert.match(clash.warnings[0], /its sibling Parcheggi pubblici/)

  // A pending proposal counts too.
  const [pending] = await proposeIcon(resident, { mark: { glyph: 'SquareParking' } })
  assert.deepEqual(pending.warnings.map((w) => w.match(/its sibling (.+):/)[1]), ['Parcheggi di interscambio', 'Parcheggi pubblici'])

  // A badge tells them apart.
  const [apart] = await proposeIcon(resident, { mark: { glyph: 'SquareParking' }, badge: { glyph: 'TrainFront' } })
  assert.deepEqual(apart.warnings, [])

  // A Provision of another Category or Entity is no sibling.
  const other = await entity(db, tag, 'Altrove')
  const far = await provision(db, other, { title: 'Parcheggi', category: 'parking' })
  assert.deepEqual((await proposeIcon(far, { mark: { glyph: 'Bike' } }))[0].warnings, [])
})

test('the precedent of an icon: those already used for the same Idea or leaf Category, in any Entity', async () => {
  const { db, tag } = ctx
  const [milano, roma, torino] = [await entity(db, tag, 'Milano'), await entity(db, tag, 'Roma'), await entity(db, tag, 'Torino')]
  const idea = (await db.query(`SELECT id FROM pol_ideas LIMIT 1`)).rows[0]?.id ?? null
  await provision(db, milano, { title: 'ZTL', category: 'access-restrictions', icon: { mark: { text: 'ZTL' } } })
  await provision(db, roma, { title: 'ZTL', category: 'access-restrictions', icon: { mark: { text: 'ZTL' } } })
  await provision(db, roma, { title: 'Divieti', category: 'access-restrictions', icon: { mark: { glyph: 'Ban' } } })
  const asked = await provision(db, torino, { title: 'ZTL', category: 'access-restrictions', ideaId: idea })

  const precedents = (await iconPrecedents(db, { provision: asked.id })).filter((p) => p.provisions.every((x) => x.entity.endsWith(tag)))
  const byCategory = precedents.filter((p) => p.by === 'category')
  assert.deepEqual(byCategory[0].icon, { mark: { text: 'ZTL' } })
  assert.deepEqual(byCategory[0].provisions.map((p) => p.entity), [`Milano ${tag}`, `Roma ${tag}`])
  assert.deepEqual(byCategory[1].icon, { mark: { glyph: 'Ban' } })

  await assert.rejects(iconPrecedents(db, {}), /Name a Provision/)
})
