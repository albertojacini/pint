import { ilike, or, sql } from 'drizzle-orm'
import type { initiatives, provisions } from './schema'

/** The records a search finds: the text is in their title, one of their other names or their tagline. */
export const matchesSearch = (table: typeof provisions | typeof initiatives, search: string) =>
  or(
    ilike(table.title, `%${search}%`),
    sql`EXISTS (SELECT 1 FROM unnest(${table.otherNames}) AS name WHERE name ILIKE ${`%${search}%`})`,
    ilike(table.tagline, `%${search}%`)
  )!
