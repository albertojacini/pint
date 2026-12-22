'use server'

import { db } from '@/lib/db/client'
import { provisions, ideas, tags, taggables, provisionTypes, provisionTypeAssocs, categories, initiatives } from '@/lib/db/schema'
import { eq, desc, asc, or, ilike, and, SQL, inArray } from 'drizzle-orm'
import type { ProvisionStatus } from '@/lib/domain/government'
import type { ProvisionIconSpec } from '@/lib/icons/spec'
import { rootCategoryKey } from '@/lib/db/root-category'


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
    .orderBy(asc(provisions.title))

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

/** The ids of a Category and of every Category below it. */
async function categoryAndBelow(key: string): Promise<string[]> {
  const tree = await db.select({ id: categories.id, key: categories.key, parentId: categories.parentId }).from(categories)
  const ids = tree.filter((c) => c.key === key).map((c) => c.id)
  for (let i = 0; i < ids.length; i++) ids.push(...tree.filter((c) => c.parentId === ids[i]).map((c) => c.id))
  return ids
}

/** A Category's title, by its key. */
export async function getCategoryTitle(key: string): Promise<string | null> {
  const [row] = await db.select({ title: categories.title }).from(categories).where(eq(categories.key, key))
  return row?.title ?? null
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
      provisionResults = await baseQuery.orderBy(asc(provisions.title))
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

/** A Category directly under a root, and how many of the Entity's Provisions are in it or below it. */
export type SectionArea = { key: string; title: string; count: number }
/** A root Category: every one is listed, in the tree's order, those with nothing too. */
export type SectionRoot = { key: string; title: string; total: number; areas: SectionArea[] }
/** One line of a list: a Provision or an Initiative, the key of its root Category, and a date. */
export type SectionItem = {
  kind: 'provision' | 'initiative'
  id: string
  slug: string
  title: string
  root: string | null
  date: string | null
}
export type ProvisionsSection = {
  total: number
  roots: SectionRoot[]
  relevant: SectionItem[]
  recent: SectionItem[]
  upcoming: SectionItem[]
}

/**
 * The overview's Provisions section: the Entity's Provisions counted by root
 * Category and sub-area, and three short lists. "Recent" and "upcoming" mix
 * what the Entity has (dated Provisions) with what its administrations do
 * (Initiatives), each ordered by one date: a Provision by the period citizens
 * live with it, an Initiative by when it ended or, while open, by the date it
 * was promised for.
 */
export async function getProvisionsSection(
  entityId: string,
  limit = 6
): Promise<ProvisionsSection> {
  const [tree, rows, plans] = await Promise.all([
    db
      .select({
        id: categories.id,
        key: categories.key,
        parentId: categories.parentId,
        title: categories.title,
      })
      .from(categories)
      .orderBy(asc(categories.orderIndex)),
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
    db
      .select({
        id: initiatives.id,
        slug: initiatives.slug,
        title: initiatives.title,
        categoryId: initiatives.categoryId,
        targetOn: initiatives.targetOn,
        endedOn: initiatives.endedOn,
      })
      .from(initiatives)
      .where(eq(initiatives.entityId, entityId)),
  ])

  // A Category's path from its root: [root, sub-area, …].
  const byId = new Map(tree.map((c) => [c.id, c]))
  const path = (id: string | null) => {
    const out: typeof tree = []
    for (
      let c = id ? byId.get(id) : undefined;
      c;
      c = c.parentId ? byId.get(c.parentId) : undefined
    )
      out.unshift(c)
    return out
  }

  const counts = new Map<string, number>()
  for (const p of rows) {
    const [root, area] = path(p.categoryId)
    if (!root) continue
    // A Provision on the root itself is counted in the root alone.
    counts.set(root.id, (counts.get(root.id) ?? 0) + 1)
    if (area) counts.set(area.id, (counts.get(area.id) ?? 0) + 1)
  }
  const roots = tree
    .filter((c) => c.parentId === null)
    .map((root) => ({
      key: root.key,
      title: root.title,
      total: counts.get(root.id) ?? 0,
      areas: tree
        .filter((c) => c.parentId === root.id && counts.has(c.id))
        .map((c) => ({ key: c.key, title: c.title, count: counts.get(c.id)! }))
        .sort((a, b) => b.count - a.count),
    }))

  const rootOf = (id: string | null) => path(id)[0]?.key ?? null
  const provision = (p: (typeof rows)[number], date: string | null): SectionItem => ({
    kind: 'provision',
    id: p.id,
    slug: p.slug,
    title: p.title,
    root: rootOf(p.categoryId),
    date,
  })
  const initiative = (i: (typeof plans)[number], date: string | null): SectionItem => ({
    kind: 'initiative',
    id: i.id,
    slug: i.slug,
    title: i.title,
    root: rootOf(i.categoryId),
    date,
  })
  const today = new Date().toISOString().slice(0, 10)

  const relevant = [...rows]
    .sort((a, b) => (b.relevance ?? -1) - (a.relevance ?? -1) || a.title.localeCompare(b.title))
    .slice(0, limit)
    .map((p) => provision(p, null))

  const recent = [
    ...rows
      .filter((p) => (p.endsOn ?? p.startsOn ?? today) < today)
      .map((p) => provision(p, p.endsOn ?? p.startsOn)),
    ...plans.filter((i) => i.endedOn).map((i) => initiative(i, i.endedOn)),
  ]
    .sort((a, b) => b.date!.localeCompare(a.date!))
    .slice(0, limit)

  const upcoming = [
    ...rows
      .filter((p) => (p.startsOn ?? p.endsOn ?? '') >= today)
      .map((p) => provision(p, p.startsOn ?? p.endsOn)),
    ...plans.filter((i) => !i.endedOn).map((i) => initiative(i, i.targetOn)),
  ]
    // No promised date sorts last.
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
    .slice(0, limit)

  return { total: rows.length, roots, relevant, recent, upcoming }
}
