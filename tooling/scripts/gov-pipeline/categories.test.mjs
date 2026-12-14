/**
 * The Category tree kept in git, and the sync that writes it to a database.
 *
 * Runs against the local database, freshly seeded (`pnpm db:reset`). Every
 * sync here is a dry run: the seeded tree is left as it was.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { resolveTarget, connect } from './target.mjs'
import { syncCategories, findCategories, dryRun } from './pipeline.mjs'
import { categoriesTree } from './categories-tree.mjs'

let db

before(async () => {
  db = await connect(resolveTarget({ prod: false }))
})
after(() => db.end())

// A copy of the tree in git, changed by `change(nodes by key)`.
function treeWith(change) {
  const tree = structuredClone(categoriesTree)
  const byKey = {}
  const index = (nodes) => nodes.forEach((n) => ((byKey[n.key] = n), index(n.children ?? [])))
  index(tree)
  change(byKey, tree)
  return tree
}

// What a sync of `tree` would do, and the Categories by key right after it.
const trySync = (tree) =>
  dryRun(db, async () => {
    const result = await syncCategories(db, tree)
    return { result, after: Object.fromEntries((await findCategories(db)).map((c) => [c.key, c])) }
  })

test('the seeded database already matches the tree in git', async () => {
  const { result, after } = await trySync(categoriesTree)
  assert.deepEqual([result.created, result.changed, result.deleted], [[], [], []])
  assert.equal(result.unchanged, Object.keys(after).length)
  assert.equal(after['access-restrictions'].path, 'Transport and Infrastructure > Traffic Management > Access Restrictions')
})

test('a node renamed and moved keeps its row; a new key is created; a key that left is deleted', async () => {
  const before = Object.fromEntries((await findCategories(db)).map((c) => [c.key, c]))
  const tree = treeWith((node) => {
    const transport = node['transport-and-infrastructure']
    transport.children = transport.children.filter((n) => n.key !== 'cycling' && n.key !== 'waterways')
    node['roads-and-streets'].children = [{ ...node.cycling, title: 'Cycle Network' }]
    node.finance.children.push({ key: 'local-taxes', title: 'Local Taxes' })
  })

  const { result, after } = await trySync(tree)

  assert.deepEqual(result.created, ['Finance > Local Taxes'])
  assert.deepEqual(result.deleted, ['Transport and Infrastructure > Waterways'])
  const moved = result.changed.find((c) => c.path.endsWith('Cycle Network'))
  assert.deepEqual(moved.fields.filter((f) => f !== 'order_index').sort(), ['parent_id', 'title'])
  assert.equal(after.cycling.id, before.cycling.id)
  assert.equal(after.cycling.path, 'Transport and Infrastructure > Roads and Streets > Cycle Network')
  assert.equal(after['local-taxes'].parent_id, before.finance.id)
  assert.equal(after.waterways, undefined)

  // A dry run: nothing of it stayed.
  assert.deepEqual(Object.fromEntries((await findCategories(db)).map((c) => [c.key, c])), before)
})

test('a Category something points at is not deleted, and nothing else of that sync is written', async () => {
  // Seeded Ideas are filed under Traffic Management.
  const tree = treeWith((node) => {
    const transport = node['transport-and-infrastructure']
    transport.children = transport.children.filter((n) => n.key !== 'traffic-management')
    node.finance.title = 'Public Finance'
  })

  await assert.rejects(
    syncCategories(db, tree),
    /Categories to delete are still in use: "Transport and Infrastructure > Traffic Management" \(\d+ in pol_ideas\)/
  )
  const finance = (await findCategories(db)).find((c) => c.key === 'finance')
  assert.equal(finance.title, 'Finance')
})

test('a tree with a key used twice, or a node without a key, is refused', async () => {
  await assert.rejects(
    syncCategories(db, treeWith((node) => node.finance.children.push({ key: 'parking', title: 'Car Parks' }))),
    /Two Categories have the key "parking"/
  )
  await assert.rejects(
    syncCategories(db, treeWith((node) => node.finance.children.push({ title: 'Local Taxes' }))),
    /A Category needs a key and a title \(under "Finance"\)/
  )
})
