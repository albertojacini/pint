import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mergeInventory, loadProvisions } from './inventory.mjs'
import { checkProvisionStatuses, checkProvisionParents } from './integrity.mjs'

const ENTITY = 'Comune di Milano'

const seeded = () => [
  { entity: ENTITY, title: 'Metropolitana', status: 'active', description: 'La rete.' },
  { entity: 'Regione Lombardia', title: 'Linea M4', status: 'active' },
]

const candidate = (fields) => ({ resolution: 'new', tagline: 'Una riga', status: 'active', names: [], ...fields })

test('a new Candidate becomes a thin Provision, with its key as slug', () => {
  const merged = mergeInventory(seeded(), {
    entity: ENTITY,
    candidates: [candidate({ key: 'zone-30', title: 'Zone 30' })],
  })
  assert.deepEqual(merged.at(-1), {
    entity: ENTITY,
    title: 'Zone 30',
    slug: 'zone-30',
    tagline: 'Una riga',
    status: 'active',
    parent: undefined,
    types: [],
  })
})

test('a parent key becomes the parent title, for new and existing Provisions alike', () => {
  const merged = mergeInventory(seeded(), {
    entity: ENTITY,
    candidates: [
      candidate({ key: 'tpl', title: 'Trasporto pubblico locale' }),
      candidate({ key: 'metropolitana', title: 'Metropolitana', resolution: 'same-as-existing', parent: 'tpl' }),
      candidate({ key: 'linea-m4', title: 'Linea M4', parent: 'metropolitana' }),
    ],
  })
  const byTitle = (title) => merged.find((p) => p.entity === ENTITY && p.title === title)
  assert.equal(byTitle('Metropolitana').parent, 'Trasporto pubblico locale')
  assert.equal(byTitle('Metropolitana').slug, 'metropolitana')
  assert.equal(byTitle('Metropolitana').description, 'La rete.')
  // Another entity's Provision with the same title is a different thing.
  assert.equal(byTitle('Linea M4').parent, 'Metropolitana')
})

test('what is not a Provision is left out', () => {
  const merged = mergeInventory(seeded(), {
    entity: ENTITY,
    candidates: [
      candidate({ key: 'pums', title: 'PUMS', resolution: 'not-a-provision' }),
      candidate({ key: 'linee-s', title: 'Linee S', resolution: 'other-entity' }),
      candidate({ key: 'pedibus', title: 'Pedibus', resolution: 'unresolved' }),
    ],
  })
  assert.equal(merged.length, 2)
})

test('the input list is not changed', () => {
  const provisions = seeded()
  mergeInventory(provisions, {
    entity: ENTITY,
    candidates: [candidate({ key: 'metropolitana', title: 'Metropolitana', resolution: 'same-as-existing' })],
  })
  assert.equal(provisions[0].slug, undefined)
})

test('same-as-existing with no seeded Provision of that title fails', () => {
  assert.throws(
    () =>
      mergeInventory(seeded(), {
        entity: ENTITY,
        candidates: [candidate({ key: 'area-c', title: 'Area C', resolution: 'same-as-existing' })],
      }),
    /no seeded Provision titled "Area C"/
  )
})

test('new with a seeded Provision of that title fails', () => {
  assert.throws(
    () =>
      mergeInventory(seeded(), {
        entity: ENTITY,
        candidates: [candidate({ key: 'metropolitana', title: 'Metropolitana' })],
      }),
    /already seeded/
  )
})

test('a parent that is not a Provision fails', () => {
  assert.throws(
    () =>
      mergeInventory(seeded(), {
        entity: ENTITY,
        candidates: [
          candidate({ key: 'pums', title: 'PUMS', resolution: 'not-a-provision' }),
          candidate({ key: 'zone-30', title: 'Zone 30', parent: 'pums' }),
        ],
      }),
    /parent "pums" is not a Provision/
  )
})

test('the real seed data and Inventories merge into a sound list', async () => {
  const provisions = await loadProvisions()
  const today = new Date().toISOString().slice(0, 10)
  assert.deepEqual([...checkProvisionStatuses(provisions, today), ...checkProvisionParents(provisions)], [])
  const slugs = provisions.filter((p) => p.slug).map((p) => `${p.entity}/${p.slug}`)
  assert.equal(new Set(slugs).size, slugs.length)
})
