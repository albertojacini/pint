/**
 * Which database the scripts in tooling/scripts talk to (categories, inventory, research, evaluation).
 *
 * Local by default. Production only when asked with --prod: the connection is
 * then read from .env.prod at the repo root (DATABASE_CONNECTION_POOLER_URL),
 * the same place tooling/scripts/dump-prod-db.sh reads it.
 *
 * DATABASE_URL can move the local target to another port or database of this
 * machine, and nowhere else: a remote host without --prod is refused.
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const LOCAL_URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
const PROD_ENV_FILE = fileURLToPath(new URL('../../../.env.prod', import.meta.url))
const PROD_ENV_KEY = 'DATABASE_CONNECTION_POOLER_URL'
// URL hostnames that are this machine.
const LOOPBACK = ['localhost', '127.0.0.1', '[::1]']

/**
 * @param {{ prod?: boolean, env?: Record<string, string | undefined>, envFile?: string }} options
 *   env and envFile are there for tests; scripts pass only `prod`.
 * @returns {{ name: 'local' | 'prod', url: string }}
 */
export function resolveTarget({ prod = false, env = process.env, envFile = PROD_ENV_FILE } = {}) {
  if (!prod) {
    const url = env.DATABASE_URL || LOCAL_URL
    const { hostname } = new URL(url)
    if (!LOOPBACK.includes(hostname)) {
      throw new Error(`DATABASE_URL points at ${hostname}: the local target is this machine only. For production pass --prod.`)
    }
    return { name: 'local', url }
  }

  const line = readFileSync(envFile, 'utf8')
    .split('\n')
    .find((l) => l.startsWith(`${PROD_ENV_KEY}=`))
  if (!line) throw new Error(`${PROD_ENV_KEY} not found in ${envFile}`)
  return { name: 'prod', url: line.slice(PROD_ENV_KEY.length + 1).trim() }
}

/** One line saying where writes will go, safe to print: no credentials. */
export function describeTarget(target) {
  const { host, pathname } = new URL(target.url)
  return `Target: ${target.name.toUpperCase()} (${host}${pathname})`
}

/** A connected pg client on the target. The caller ends it. */
export async function connect(target) {
  const client = new pg.Client({ connectionString: target.url })
  await client.connect()
  return client
}
