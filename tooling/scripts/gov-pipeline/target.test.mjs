import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resolveTarget, describeTarget } from './target.mjs'

// No test here opens a connection: choosing the database is pure.

test('without --prod the target is the local database', () => {
  const target = resolveTarget({ prod: false, env: {} })
  assert.deepEqual(target, {
    name: 'local',
    url: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
  })
})

test('DATABASE_URL overrides the local default', () => {
  const target = resolveTarget({ prod: false, env: { DATABASE_URL: 'postgresql://u:p@localhost:6000/x' } })
  assert.deepEqual(target, { name: 'local', url: 'postgresql://u:p@localhost:6000/x' })
})

test('a DATABASE_URL on another machine is refused: without --prod the target is this machine', () => {
  for (const host of ['aws-0.pooler.supabase.com:6543', 'db.abc.supabase.co', '10.0.0.5:5432', 'localhost.example.org']) {
    assert.throws(
      () => resolveTarget({ prod: false, env: { DATABASE_URL: `postgresql://u:s3cret@${host}/postgres` } }),
      (error) => /DATABASE_URL points at .*: the local target is this machine only/.test(error.message) && !error.message.includes('s3cret')
    )
  }
  for (const host of ['localhost', '127.0.0.1:54322', '[::1]:5432']) {
    const url = `postgresql://u:p@${host}/postgres`
    assert.deepEqual(resolveTarget({ prod: false, env: { DATABASE_URL: url } }), { name: 'local', url })
  }
})

test('--prod reads the pooler URL from .env.prod and ignores DATABASE_URL', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gov-pipeline-'))
  const envFile = join(dir, '.env.prod')
  writeFileSync(
    envFile,
    'OTHER=1\nDATABASE_CONNECTION_POOLER_URL=postgresql://postgres.abc:s3cret@aws-0.pooler.supabase.com:6543/postgres?sslmode=require\n'
  )
  const target = resolveTarget({
    prod: true,
    env: { DATABASE_URL: 'postgresql://u:p@localhost:6000/x' },
    envFile,
  })
  assert.deepEqual(target, {
    name: 'prod',
    url: 'postgresql://postgres.abc:s3cret@aws-0.pooler.supabase.com:6543/postgres?sslmode=require',
  })
})

test('the printed target names the database and host, never the password', () => {
  const line = describeTarget({
    name: 'prod',
    url: 'postgresql://postgres.abc:s3cret@aws-0.pooler.supabase.com:6543/postgres',
  })
  assert.equal(line, 'Target: PROD (aws-0.pooler.supabase.com:6543/postgres)')
})
