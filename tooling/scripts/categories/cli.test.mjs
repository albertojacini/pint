/**
 * The command line, run as a subprocess the way `pnpm categories` runs it.
 * Needs the local database, freshly seeded (`pnpm db:reset`).
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const CLI = fileURLToPath(new URL('./cli.mjs', import.meta.url))

const cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })
const json = (...args) => {
  const result = cli(...args)
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}

test('--help describes every command without touching a database', () => {
  const result = cli('--help', '--prod')
  assert.equal(result.status, 0)
  assert.equal(result.stderr, '')
  for (const command of ['sync', 'find']) assert.match(result.stdout, new RegExp(`^  ${command} `, 'm'))
})

test('an unknown command prints the help and fails', () => {
  const result = cli('explode')
  assert.equal(result.status, 1)
  assert.match(result.stdout, /pnpm categories <command>/)
})

test('sync says what it would change and writes nothing without --commit', () => {
  const result = cli('sync')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stderr, /Target: LOCAL/)
  const printed = JSON.parse(result.stdout)
  assert.equal(printed.committed, false)
  assert.deepEqual([printed.created, printed.changed, printed.deleted], [[], [], []])
  assert.ok(printed.unchanged > 0)
})

test('find lists the tree by path, filtered by part of a path', () => {
  const [category] = json('find', '--text', 'traffic management > access')
  assert.equal(category.path, 'Transport and Infrastructure > Traffic Management > Access Restrictions')
  assert.equal(category.key, 'access-restrictions')
})
