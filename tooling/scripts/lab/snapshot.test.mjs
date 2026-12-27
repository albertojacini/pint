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

/** Asserts the list is there and not empty, so the checks run over it prove something. */
function nonEmpty(list, what) {
  assert.ok(Array.isArray(list) && list.length > 0, `no ${what}`)
  return list
}

test('the Entity is Milano', () => {
  assert.equal(snapshot.entity.slug, 'comune-di-milano')
  assert.equal(snapshot.entity.name, 'Comune di Milano')
})

test('the Category tree is whole: it has roots, and every parent is in it', () => {
  const keys = new Set(nonEmpty(snapshot.categories, 'Categories').map((c) => c.key))
  assert.ok(snapshot.categories.some((c) => c.parent === null), 'no root Category')
  for (const category of snapshot.categories) {
    if (category.parent !== null) assert.ok(keys.has(category.parent), `${category.key}: no parent ${category.parent}`)
  }
})

test('coverage is by root Category', () => {
  const roots = new Set(snapshot.categories.filter((c) => c.parent === null).map((c) => c.key))
  for (const row of nonEmpty(snapshot.coverage, 'coverage')) {
    assert.ok(roots.has(row.category), `${row.category} is no root`)
    assert.ok(row.sweptOn || row.describedOn)
  }
})

test("Provisions are the Entity's, each in a Category of the tree, under a parent Provision that is there", () => {
  const categories = new Set(snapshot.categories.map((c) => c.key))
  const provisions = new Set(nonEmpty(snapshot.provisions, 'Provisions').map((p) => p.slug))
  assert.ok(snapshot.provisions.some((p) => p.parent !== null), 'no Provision has a parent: the check proves nothing')
  for (const provision of snapshot.provisions) {
    if (provision.category !== null) assert.ok(categories.has(provision.category), `${provision.slug}: no Category ${provision.category}`)
    if (provision.parent !== null) assert.ok(provisions.has(provision.parent), `${provision.slug}: no parent ${provision.parent}`)
  }
})

test("Initiatives are the Entity's, launched by one of its Administrations; every target carries an effect", () => {
  const administrations = new Set(nonEmpty(snapshot.administrations, 'Administrations').map((a) => a.name))
  const provisions = new Set(snapshot.provisions.map((p) => p.slug))
  for (const initiative of nonEmpty(snapshot.initiatives, 'Initiatives')) {
    if (initiative.administration !== null) assert.ok(administrations.has(initiative.administration), `${initiative.slug}: no ${initiative.administration}`)
    for (const target of initiative.targets) {
      // Any target, including a Provision of another Entity, says what the Initiative does to it.
      assert.ok(['creates', 'changes', 'ends'].includes(target.effect), `${initiative.slug} → ${target.provision}: effect ${target.effect}`)
      if (target.entity === undefined) {
        assert.ok(provisions.has(target.provision), `${initiative.slug}: no Provision ${target.provision}`)
      } else {
        // Another Entity's Provision is not in this file: it names its Entity instead.
        assert.notEqual(target.entity, snapshot.entity.slug, `${initiative.slug}: own Provision ${target.provision} marked foreign`)
        assert.ok(target.entity && target.provision, `${initiative.slug}: target without Entity or Provision`)
      }
    }
  }
  assert.ok(snapshot.initiatives.some((i) => i.targets.length > 0), 'no Initiative has a target: the check proves nothing')
})

test('other names come with their record', () => {
  for (const kind of ['provisions', 'initiatives']) nonEmpty(snapshot[kind].flatMap((r) => r.otherNames), `other names of ${kind}`)
})

test('the check day comes with its record, where there is one', () => {
  for (const kind of ['provisions', 'initiatives']) {
    for (const day of nonEmpty(snapshot[kind].map((r) => r.checkedOn).filter(Boolean), `check days of ${kind}`)) assert.match(day, /^\d{4}-\d{2}-\d{2}$/)
  }
})

test('Figures come with their record, each a number with a unit and a standing', () => {
  for (const kind of ['provisions', 'initiatives']) {
    for (const figure of nonEmpty(snapshot[kind].flatMap((r) => r.figures), `Figures of ${kind}`)) {
      assert.equal(typeof figure.value, 'number')
      assert.ok(figure.unit, `${figure.label}: no unit`)
      assert.ok(['intended', 'observed'].includes(figure.standing), `${figure.label}: standing ${figure.standing}`)
    }
  }
})

test('Artifacts come with their record, every row with every column', () => {
  for (const kind of ['provisions', 'initiatives']) {
    for (const { title, asOf, content } of nonEmpty(snapshot[kind].flatMap((r) => r.artifacts), `Artifacts of ${kind}`)) {
      assert.match(asOf, /^\d{4}-\d{2}-\d{2}$/)
      for (const row of nonEmpty(content.rows, title)) assert.deepEqual(new Set(Object.keys(row)), new Set(content.columns.map((c) => c.key)))
    }
  }
})

test('Changes target a record in the snapshot and cite an Event in it; every Event is cited', () => {
  const records = {
    entity: new Set([snapshot.entity.slug]),
    provision: new Set(snapshot.provisions.map((p) => p.slug)),
    initiative: new Set(snapshot.initiatives.map((i) => i.slug)),
    administration: new Set(snapshot.administrations.map((a) => a.name)),
  }
  const events = new Set(nonEmpty(snapshot.events, 'Events').map((e) => e.key))
  for (const change of nonEmpty(snapshot.changes, 'Changes')) {
    assert.ok(records[change.target.type].has(change.target.key), `no ${change.target.type} ${change.target.key}`)
    if (change.event !== null) assert.ok(events.has(change.event), `no Event ${change.event}`)
    if (change.initiative !== null) assert.ok(records.initiative.has(change.initiative), `no Initiative ${change.initiative}`)
  }
  assert.deepEqual(events, new Set(snapshot.changes.map((c) => c.event).filter(Boolean)))
})

test('two runs write the same bytes', () => {
  assert.equal(snapshotText(), snapshotText())
})
