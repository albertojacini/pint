/**
 * `pnpm lab:snapshot`, run as a subprocess against the local database, freshly
 * seeded (`pnpm db:reset`). It writes into a temporary folder, not the lab's.
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const CLI = fileURLToPath(new URL('./snapshot.mjs', import.meta.url))

/** Run the command into a new folder. @returns the file it wrote, as text. */
function snapshotText() {
  const out = mkdtempSync(join(tmpdir(), 'lab-snapshot-'))
  const result = spawnSync(process.execPath, [CLI, '--out', out], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stderr, /Target: LOCAL/)
  return readFileSync(join(out, 'comune-di-milano.json'), 'utf8')
}

const snapshot = JSON.parse(snapshotText())

test('the Entity is Milano', () => {
  assert.equal(snapshot.entity.slug, 'comune-di-milano')
  assert.equal(snapshot.entity.name, 'Comune di Milano')
})

test('the Category tree is whole: 14 roots, and every parent is in it', () => {
  const keys = new Set(snapshot.categories.map((c) => c.key))
  assert.equal(snapshot.categories.filter((c) => c.parent === null).length, 14)
  for (const category of snapshot.categories) {
    if (category.parent !== null) assert.ok(keys.has(category.parent), `${category.key}: no parent ${category.parent}`)
  }
})

test("Provisions are the Entity's, each in a Category of the tree, under a parent Provision that is there", () => {
  const categories = new Set(snapshot.categories.map((c) => c.key))
  const provisions = new Set(snapshot.provisions.map((p) => p.slug))
  assert.equal(snapshot.provisions.length, 68)
  assert.ok(snapshot.provisions.some((p) => p.parent !== null), 'no Provision has a parent: the check proves nothing')
  for (const provision of snapshot.provisions) {
    if (provision.category !== null) assert.ok(categories.has(provision.category), `${provision.slug}: no Category ${provision.category}`)
    if (provision.parent !== null) assert.ok(provisions.has(provision.parent), `${provision.slug}: no parent ${provision.parent}`)
  }
  const expo = snapshot.provisions.find((p) => p.slug === 'expo-milano-2015')
  assert.deepEqual([expo.startsOn, expo.types], ['2015-05-01', ['hosting']])
})

test("Initiatives are the Entity's, launched by one of its Administrations, each target a Provision that is there with an effect", () => {
  const administrations = new Set(snapshot.administrations.map((a) => a.name))
  const provisions = new Set(snapshot.provisions.map((p) => p.slug))
  assert.equal(snapshot.initiatives.length, 5)
  for (const initiative of snapshot.initiatives) {
    if (initiative.administration !== null) assert.ok(administrations.has(initiative.administration), `${initiative.slug}: no ${initiative.administration}`)
    for (const target of initiative.targets.filter((t) => !t.entity)) {
      assert.ok(provisions.has(target.provision), `${initiative.slug}: no Provision ${target.provision}`)
      assert.ok(['creates', 'changes', 'ends'].includes(target.effect), `${initiative.slug}: effect ${target.effect}`)
    }
  }
  const m1 = snapshot.initiatives.find((i) => i.slug === 'prolungamento-m1-monza-bettola')
  assert.deepEqual(
    [m1.status, m1.administration, m1.startedOn, m1.plannedCost, m1.targets],
    ['in_progress', 'Milan City Council 2021-2026', '2026-06-01', 140000000, [{ provision: 'metropolitana', effect: 'changes' }]]
  )
})

test('Changes target a record in the snapshot and cite an Event in it; every Event is cited', () => {
  const records = {
    entity: new Set([snapshot.entity.slug]),
    provision: new Set(snapshot.provisions.map((p) => p.slug)),
    initiative: new Set(snapshot.initiatives.map((i) => i.slug)),
    administration: new Set(snapshot.administrations.map((a) => a.name)),
  }
  const events = new Set(snapshot.events.map((e) => e.key))
  assert.equal(snapshot.changes.length, 47)
  assert.equal(snapshot.events.length, 30)
  for (const change of snapshot.changes) {
    assert.ok(records[change.target.type].has(change.target.key), `no ${change.target.type} ${change.target.key}`)
    if (change.event !== null) assert.ok(events.has(change.event), `no Event ${change.event}`)
    if (change.initiative !== null) assert.ok(records.initiative.has(change.initiative), `no Initiative ${change.initiative}`)
  }
  assert.deepEqual(events, new Set(snapshot.changes.map((c) => c.event).filter(Boolean)))
  assert.ok(events.has('2025-01-15-approvazione-bilancio-previsionale-2025'))
})

test('two runs write the same bytes', () => {
  assert.equal(snapshotText(), snapshotText())
})
