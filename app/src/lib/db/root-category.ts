import { sql } from 'drizzle-orm'
import { provisions } from './schema'

// The key of a Provision's root Category, which colors its icon: its
// Category's ancestors, up to the root. The tree is at most five deep.
export const rootCategoryKey = sql<string | null>`(
  SELECT COALESCE(c5.key, c4.key, c3.key, c2.key, c1.key) FROM tax_categories c1
  LEFT JOIN tax_categories c2 ON c2.id = c1.parent_id
  LEFT JOIN tax_categories c3 ON c3.id = c2.parent_id
  LEFT JOIN tax_categories c4 ON c4.id = c3.parent_id
  LEFT JOIN tax_categories c5 ON c5.id = c4.parent_id
  WHERE c1.id = ${provisions.categoryId})`
