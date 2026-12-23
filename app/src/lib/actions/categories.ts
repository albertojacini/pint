'use server'

import { db } from '@/lib/db/client'
import { categories } from '@/lib/db/schema'
import { asc, eq } from 'drizzle-orm'
import type { CategoryNode } from '@/lib/domain/category-section'

/** Every Category, in the tree's order. */
export async function getCategoryTree(): Promise<CategoryNode[]> {
  return db
    .select({
      id: categories.id,
      key: categories.key,
      parentId: categories.parentId,
      title: categories.title,
    })
    .from(categories)
    .orderBy(asc(categories.orderIndex))
}

/** The ids of a Category and of every Category below it. */
export async function categoryAndBelow(key: string): Promise<string[]> {
  const tree = await getCategoryTree()
  const ids = tree.filter((c) => c.key === key).map((c) => c.id)
  for (let i = 0; i < ids.length; i++) ids.push(...tree.filter((c) => c.parentId === ids[i]).map((c) => c.id))
  return ids
}

/** A Category's title, null when there is none with this key. */
export async function getCategoryTitle(key: string): Promise<string | null> {
  const [row] = await db.select({ title: categories.title }).from(categories).where(eq(categories.key, key))
  return row?.title ?? null
}
