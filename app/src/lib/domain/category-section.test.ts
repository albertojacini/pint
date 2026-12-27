import { test } from 'node:test'
import assert from 'node:assert/strict'
import { countByCategory, coverageNote, rootKeyOf, type CategoryNode } from './category-section.ts'

const node = (id: string, parentId: string | null): CategoryNode => ({ id, key: id, parentId, title: id })
const tree = [node('transport', null), node('health', null), node('roads', 'transport'), node('transit', 'transport'), node('metro', 'transit')]

test('a record is counted in its root and in the sub-area above it', () => {
  const [transport, health] = countByCategory(tree, ['metro', 'transit', 'roads', 'transport', null])
  assert.equal(transport.total, 4)
  assert.deepEqual(transport.areas.map((a) => [a.key, a.count]), [['transit', 2], ['roads', 1]])
  assert.deepEqual([health.total, health.areas], [0, []])
})

test('the root of a Category, null without one', () => {
  assert.equal(rootKeyOf(tree, 'metro'), 'transport')
  assert.equal(rootKeyOf(tree, null), null)
})

test('a root never swept is not yet covered, one swept and not described is listed only', () => {
  const note = (sweptOn: string | null, describedOn: string | null) => coverageNote([{ key: 'health', sweptOn, describedOn }], 'health')
  assert.equal(note(null, null), 'notYetCovered')
  assert.equal(coverageNote([], 'health'), 'notYetCovered')
  assert.equal(note('2026-01-01', null), 'listedOnly')
  assert.equal(note('2026-01-01', '2026-02-01'), null)
})
