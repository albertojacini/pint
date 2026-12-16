// The app is given no access to the pipelines' tables (inventory_*,
// enrichment_*) or to Edits (research_edits): its client connects as the database owner, past
// RLS, so the guard is that nothing in the app imports their schema files.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SRC = resolve(HERE, '../../..')
const SHUT = ['inventory', 'research', 'enrichment'].map((name) => join(HERE, name))
// research.ts builds on inventory.ts and enrichment.ts: they may import each other.
const ALLOWED = SHUT.map((path) => `${path}.ts`)

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx|mts|js|mjs)$/.test(name) ? [path] : []
  })

// Every module a file imports or re-exports, as an absolute path without extension.
function imported(file: string): string[] {
  const text = readFileSync(file, 'utf8')
  const specifiers = [...text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1])
  return specifiers.map((s) =>
    s.startsWith('@/') ? join(SRC, s.slice(2)) : s.startsWith('.') ? resolve(dirname(file), s) : s
  ).map((s) => s.replace(/\.(ts|tsx|js|mjs)$/, ''))
}

test('nothing under app/src imports the schema of the pipelines or of Edits', () => {
  const offenders = files(SRC)
    .filter((file) => !ALLOWED.includes(file))
    .flatMap((file) => imported(file).filter((m) => SHUT.includes(m)).map((m) => `${relative(SRC, file)} -> ${relative(SRC, m)}`))
  assert.deepEqual(offenders, [])
})

test('the check sees an import of them, relative or by alias', () => {
  const index = join(HERE, 'index.ts')
  assert.ok(SHUT.includes(resolve(dirname(index), './inventory')))
  assert.ok(SHUT.includes(join(SRC, 'lib/db/schema/research')))
})
