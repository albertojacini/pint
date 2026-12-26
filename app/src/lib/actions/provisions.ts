'use server'

import { db } from '@/lib/db/client'
import { provisions, ideas, tags, taggables, provisionTypes, provisionTypeAssocs } from '@/lib/db/schema'
import { eq, desc, asc, or, ilike, and, sql, SQL, inArray } from 'drizzle-orm'
import type { ProvisionStatus } from '@/lib/domain/government'
import type { ProvisionIconSpec } from '@/lib/icons/spec'
import { rootCategoryKey } from '@/lib/db/root-category'
import { categoryAndBelow, getCategoryTree } from '@/lib/actions/categories'
import {
  countByCategory,
  rootKeyOf,
  type SectionItem,
  type SectionRoot,
} from '@/lib/domain/category-section'


// Tag type definition
export type Tag = {
  id: string
  name: string
  slug: string
  category: string | null
  color: string | null
}

// Provision type definition
export type ProvisionType = {
  id: string
  code: string
  label: string
  description: string | null
  icon: string | null
  color: string | null
}

// Provision with tags
export type ProvisionWithTags = {
  id: string
  slug: string
  title: string
  tagline: string | null
  // Null until Enrichment sets it; drawn in the root Category's color
  icon: ProvisionIconSpec | null
  rootCategory: string | null
  types: ProvisionType[]
  // Null when no Document read states it
  status: ProvisionStatus | null
  relevance: number | null
  ideaId: string | null
  ideaTitle: string | null
  highlights: { items: Array<{ label: string; value: string }> } | null
  changelog: { items: Array<{ timestamp: string; label: string }> } | null
  tags: Tag[]
}

/**
 * Helper function to fetch types for provisions
 */
async function getProvisionTypes(provisionIds: string[]): Promise<Record<string, ProvisionType[]>> {
  if (provisionIds.length === 0) return {}

  const typeResults = await db
    .select({
      provisionId: provisionTypeAssocs.provisionId,
      typeId: provisionTypes.id,
      code: provisionTypes.code,
      label: provisionTypes.label,
      description: provisionTypes.description,
      icon: provisionTypes.icon,
      color: provisionTypes.color,
    })
    .from(provisionTypeAssocs)
    .innerJoin(provisionTypes, eq(provisionTypeAssocs.typeId, provisionTypes.id))
    .where(inArray(provisionTypeAssocs.provisionId, provisionIds))

  // Group types by provision
  return typeResults.reduce((acc, row) => {
    if (!acc[row.provisionId]) {
      acc[row.provisionId] = []
    }
    acc[row.provisionId].push({
      id: row.typeId,
      code: row.code,
      label: row.label,
      description: row.description,
      icon: row.icon,
      color: row.color,
    })
    return acc
  }, {} as Record<string, ProvisionType[]>)
}

export async function getProvisionById(provisionId: string): Promise<ProvisionWithTags | null> {
  // Fetch provision
  const provisionResult = await db
    .select({
      id: provisions.id,
      slug: provisions.slug,
      title: provisions.title,
      tagline: provisions.tagline,
      icon: provisions.icon,
      rootCategory: rootCategoryKey,
      status: provisions.status,
      relevance: provisions.relevance,
      ideaId: ideas.id,
      ideaTitle: ideas.title,
      highlights: provisions.highlights,
      changelog: provisions.changelog,
    })
    .from(provisions)
    .leftJoin(ideas, eq(provisions.ideaId, ideas.id))
    .where(eq(provisions.id, provisionId))
    .limit(1)

  if (provisionResult.length === 0) {
    return null
  }

  const provision = provisionResult[0]

  // Fetch types
  const typesByProvision = await getProvisionTypes([provisionId])

  // Fetch tags
  const provisionTags = await db
    .select({
      tagId: tags.id,
      tagName: tags.name,
      tagSlug: tags.slug,
      tagCategory: tags.category,
      tagColor: tags.color,
    })
    .from(taggables)
    .innerJoin(tags, eq(taggables.tagId, tags.id))
    .where(and(
      eq(taggables.taggableType, 'provision'),
      eq(taggables.taggableId, provisionId)
    ))

  return {
    id: provision.id,
    slug: provision.slug,
    title: provision.title,
    tagline: provision.tagline,
    icon: provision.icon,
    rootCategory: provision.rootCategory,
    types: typesByProvision[provisionId] || [],
    status: provision.status,
    relevance: provision.relevance,
    ideaId: provision.ideaId,
    ideaTitle: provision.ideaTitle,
    highlights: provision.highlights as { items: Array<{ label: string; value: string }> } | null,
    changelog: provision.changelog as { items: Array<{ timestamp: string; label: string }> } | null,
    tags: provisionTags.map(t => ({
      id: t.tagId,
      name: t.tagName,
      slug: t.tagSlug,
      category: t.tagCategory,
      color: t.tagColor,
    }))
  }
}

// The order of every list unless the reader asks for another: most relevant
// first, those not judged yet last, then by title.
const byRelevance = [sql`${provisions.relevance} desc nulls last`, asc(provisions.title)]

// Tree node for hierarchical provision display
export type ProvisionTreeNode = {
  id: string
  slug: string
  title: string
  parentId: string | null
  // Null when no Document read states it
  status: ProvisionStatus | null
  relevance: number | null
  types: ProvisionType[]
  children: ProvisionTreeNode[]
}

export async function getProvisionTreeByEntity(entityId: string): Promise<ProvisionTreeNode[]> {
  const rows = await db
    .select({
      id: provisions.id,
      slug: provisions.slug,
      title: provisions.title,
      parentId: provisions.parentId,
      status: provisions.status,
      relevance: provisions.relevance,
    })
    .from(provisions)
    .where(eq(provisions.entityId, entityId))
    .orderBy(...byRelevance)

  const provisionIds = rows.map(r => r.id)
  const typesByProvision = await getProvisionTypes(provisionIds)

  const nodes: ProvisionTreeNode[] = rows.map(r => ({
    ...r,
    types: typesByProvision[r.id] || [],
    children: [],
  }))

  // Build tree: index by id, then attach children
  const byId = new Map(nodes.map(n => [n.id, n]))
  const roots: ProvisionTreeNode[] = []

  for (const node of nodes) {
    if (node.parentId && byId.has(node.parentId)) {
      byId.get(node.parentId)!.children.push(node)
    } else {
      roots.push(node)
    }
  }

  return roots
}

export async function getFilteredProvisions(
  entityId: string,
  filters: {
    search?: string
    type?: string
    status?: string
    sort?: string
    /** The key of a Category: only Provisions in it or below it. */
    category?: string
  }
): Promise<ProvisionWithTags[]> {
  // Build where conditions
  const conditions: SQL[] = [eq(provisions.entityId, entityId)]

  if (filters.category) {
    conditions.push(inArray(provisions.categoryId, await categoryAndBelow(filters.category)))
  }

  if (filters.search) {
    conditions.push(
      or(
        ilike(provisions.title, `%${filters.search}%`),
        ilike(provisions.tagline, `%${filters.search}%`)
      )!
    )
  }

  if (filters.status) {
    conditions.push(eq(provisions.status, filters.status as any))
  }

  // Build base query
  let baseQuery = db
    .select({
      id: provisions.id,
      slug: provisions.slug,
      title: provisions.title,
      tagline: provisions.tagline,
      icon: provisions.icon,
      rootCategory: rootCategoryKey,
      status: provisions.status,
      relevance: provisions.relevance,
      ideaId: ideas.id,
      ideaTitle: ideas.title,
      highlights: provisions.highlights,
      changelog: provisions.changelog,
    })
    .from(provisions)
    .leftJoin(ideas, eq(provisions.ideaId, ideas.id))
    .$dynamic()

  // If filtering by type, join with type associations
  if (filters.type) {
    baseQuery = baseQuery
      .innerJoin(provisionTypeAssocs, eq(provisions.id, provisionTypeAssocs.provisionId))
      .innerJoin(provisionTypes, eq(provisionTypeAssocs.typeId, provisionTypes.id))
      .where(and(...conditions, eq(provisionTypes.code, filters.type)))
  } else {
    baseQuery = baseQuery.where(and(...conditions))
  }

  // Apply sorting and execute
  let provisionResults: any[]
  switch (filters.sort) {
    case 'title-asc':
      provisionResults = await baseQuery.orderBy(asc(provisions.title))
      break
    case 'title-desc':
      provisionResults = await baseQuery.orderBy(desc(provisions.title))
      break
    default:
      provisionResults = await baseQuery.orderBy(...byRelevance)
      break
  }

  // If no provisions, return empty array
  if (provisionResults.length === 0) {
    return []
  }

  // Fetch types for all provisions
  const provisionIds = provisionResults.map(p => p.id)
  const typesByProvision = await getProvisionTypes(provisionIds)

  // Fetch tags for all provisions
  const provisionTags = await db
    .select({
      provisionId: taggables.taggableId,
      tagId: tags.id,
      tagName: tags.name,
      tagSlug: tags.slug,
      tagCategory: tags.category,
      tagColor: tags.color,
    })
    .from(taggables)
    .innerJoin(tags, eq(taggables.tagId, tags.id))
    .where(and(
      eq(taggables.taggableType, 'provision'),
      inArray(taggables.taggableId, provisionIds)
    ))

  // Group tags by provision
  const tagsByProvision = provisionTags.reduce((acc, row) => {
    if (!acc[row.provisionId]) {
      acc[row.provisionId] = []
    }
    acc[row.provisionId].push({
      id: row.tagId,
      name: row.tagName,
      slug: row.tagSlug,
      category: row.tagCategory,
      color: row.tagColor,
    })
    return acc
  }, {} as Record<string, Tag[]>)

  // Merge provisions with types and tags
  return provisionResults.map(p => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    tagline: p.tagline,
    icon: p.icon,
    rootCategory: p.rootCategory,
    types: typesByProvision[p.id] || [],
    status: p.status,
    relevance: p.relevance,
    ideaId: p.ideaId,
    ideaTitle: p.ideaTitle,
    highlights: p.highlights as { items: Array<{ label: string; value: string }> } | null,
    changelog: p.changelog as { items: Array<{ timestamp: string; label: string }> } | null,
    tags: tagsByProvision[p.id] || []
  }))
}

// --- The overview's Provisions section ---

export type ProvisionsSection = {
  total: number
  roots: SectionRoot[]
  relevant: SectionItem[]
  recent: SectionItem[]
  upcoming: SectionItem[]
}

/**
 * The overview's Provisions section: the Entity's Provisions counted by root
 * Category and sub-area, and three short lists. "Recent" and "upcoming" are
 * ordered by the period citizens live with a Provision.
 */
export async function getProvisionsSection(
  entityId: string,
  limit = 6
): Promise<ProvisionsSection> {
  const [tree, rows] = await Promise.all([
    getCategoryTree(),
    db
      .select({
        id: provisions.id,
        slug: provisions.slug,
        title: provisions.title,
        categoryId: provisions.categoryId,
        relevance: provisions.relevance,
        startsOn: provisions.startsOn,
        endsOn: provisions.endsOn,
      })
      .from(provisions)
      .where(eq(provisions.entityId, entityId)),
  ])

  const item = (p: (typeof rows)[number], date: string | null): SectionItem => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    root: rootKeyOf(tree, p.categoryId),
    date,
  })
  const today = new Date().toISOString().slice(0, 10)

  const relevant = [...rows]
    .sort((a, b) => (b.relevance ?? -1) - (a.relevance ?? -1) || a.title.localeCompare(b.title))
    .slice(0, limit)
    .map((p) => item(p, null))

  const recent = rows
    .filter((p) => (p.endsOn ?? p.startsOn ?? today) < today)
    .map((p) => item(p, p.endsOn ?? p.startsOn))
    .sort((a, b) => b.date!.localeCompare(a.date!))
    .slice(0, limit)

  const upcoming = rows
    .filter((p) => (p.startsOn ?? p.endsOn ?? '') >= today)
    .map((p) => item(p, p.startsOn ?? p.endsOn))
    .sort((a, b) => a.date!.localeCompare(b.date!))
    .slice(0, limit)

  return {
    total: rows.length,
    roots: countByCategory(tree, rows.map((p) => p.categoryId)),
    relevant,
    recent,
    upcoming,
  }
}
