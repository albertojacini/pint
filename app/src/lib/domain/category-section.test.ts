import { test } from 'node:test'
import assert from 'node:assert/strict'
import { countByCategory, rootKeyOf, type CategoryNode } from './category-section.ts'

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
