'use server'

import { db } from '@/lib/db/client'
import { categories, coverage } from '@/lib/db/schema'
import { and, asc, eq, isNull } from 'drizzle-orm'
import type { RootCoverage } from '@/lib/domain/category-section'

/** What of an Entity Pint has looked at: every root Category, in the tree's order. */
export async function getCoverage(entityId: string): Promise<RootCoverage[]> {
  return db
    .select({ key: categories.key, sweptOn: coverage.sweptOn, describedOn: coverage.describedOn })
    .from(categories)
    .leftJoin(coverage, and(eq(coverage.categoryId, categories.id), eq(coverage.entityId, entityId)))
    .where(isNull(categories.parentId))
    .orderBy(asc(categories.orderIndex))
}
