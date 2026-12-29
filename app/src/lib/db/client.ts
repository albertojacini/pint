import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'

// Check for database URL
if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL environment variable is not set')
}

// Create a postgres connection
const client = postgres(process.env.DATABASE_URL, {
  prepare: false,
  // Never send a query down a connection that is still busy: it waits for a free
  // one. The pooler (transaction mode) stalls on such queries, and a page that
  // runs more at once than there are connections never loads. 1 still lets one through.
  // @ts-expect-error: a real option of postgres.js, missing from its types
  max_pipeline: 0,
})

// Create and export the drizzle instance
export const db = drizzle(client, { schema })
