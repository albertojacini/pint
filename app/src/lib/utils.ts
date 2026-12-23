import { sql, type SQL, type Column } from 'drizzle-orm'

export { cn } from './cn'

/**
 * Create a SQL condition to match UUID by prefix (casts to text for LIKE)
 * Used for slug-based routing where we match by first 4 chars of UUID
 */
export function idStartsWith(column: Column, prefix: string): SQL {
  return sql`${column}::text LIKE ${prefix + '%'}`
}

/**
 * Generate a slug from a text string
 * e.g., "Comune di Milano" → "comune-di-milano"
 */
export function generateSlug(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove accents
    .replace(/[^a-z0-9\s-]/g, '') // Remove special chars
    .trim()
    .replace(/\s+/g, '-') // Replace spaces with hyphens
    .replace(/-+/g, '-') // Replace multiple hyphens with single
}

/**
 * Create a URL-friendly slug with ID prefix
 * e.g., id="a1b2c3d4-..." + name="Comune di Milano" → "a1b2-comune-di-milano"
 */
export function createUrlSlug(id: string, text: string): string {
  const idPrefix = id.substring(0, 4)
  const slug = generateSlug(text)
  return `${idPrefix}-${slug}`
}

/**
 * Parse a URL slug to extract the ID prefix
 * e.g., "a1b2-comune-di-milano" → { idPrefix: "a1b2", slug: "comune-di-milano" }
 */
export function parseUrlSlug(urlSlug: string): { idPrefix: string; slug: string } {
  const idPrefix = urlSlug.substring(0, 4)
  const slug = urlSlug.substring(5) // Skip "a1b2-"
  return { idPrefix, slug }
}

/**
 * Build entity URL path
 */
export function entityPath(entity: { id: string; slug: string }): string {
  return `/entities/${entity.id.substring(0, 4)}-${entity.slug}`
}

/**
 * Build initiative URL path
 */
export function initiativePath(
  entity: { id: string; slug: string },
  initiative: { id: string; slug: string }
): string {
  return `/entities/${entity.id.substring(0, 4)}-${entity.slug}/initiatives/${initiative.id.substring(0, 4)}-${initiative.slug}`
}

/**
 * Build provision URL path
 */
export function provisionPath(
  entity: { id: string; slug: string },
  provision: { id: string; slug: string }
): string {
  return `/entities/${entity.id.substring(0, 4)}-${entity.slug}/provisions/${provision.id.substring(0, 4)}-${provision.slug}`
}

/** How far a date is from today, in the largest unit that fits: "5d", "3w", "2mo", "1y". */
export function distance(date: string, today: Date): string {
  const days = Math.abs(Math.round((new Date(date).getTime() - today.getTime()) / 86_400_000))
  if (days < 14) return `${days}d`
  if (days < 60) return `${Math.round(days / 7)}w`
  if (days < 365) return `${Math.round(days / 30)}mo`
  return `${Math.round(days / 365)}y`
}
