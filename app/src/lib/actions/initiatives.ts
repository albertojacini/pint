'use server'

import { db } from '@/lib/db/client'
import {
  initiatives,
  initiativeProvisions,
  provisions,
  administrations,
  entities,
  changes,
  members,
  people,
} from '@/lib/db/schema'
import { and, asc, eq, inArray, sql, type SQL } from 'drizzle-orm'
import { matchesSearch } from '@/lib/db/name-search'
import { idStartsWith } from '@/lib/utils'
import type { InitiativeEffect, InitiativeStatus } from '@/lib/domain/government'
import { getFigures } from '@/lib/actions/figures'
import type { Figure } from '@/lib/domain/figures'
import { categoryAndBelow, getCategoryTree } from '@/lib/actions/categories'
import {
  countByCategory,
  rootKeyOf,
  type SectionItem,
  type SectionRoot,
} from '@/lib/domain/category-section'
import {
  getDeliveryStage,
  getDeliveryStanding,
  getDeliveryFigures,
  getDeliveryVerdict,
  getDeliverySlip,
  getExtents,
  getAdministrationInOffice,
  type DeliveryChange,
  type DeliveryFigures,
  type DeliverySlip,
  type DeliveryStage,
  type DeliveryStanding,
  type DeliveryVerdict,
  type Extent,
} from '@/lib/domain/initiative-delivery'

// An initiative with everything a page needs to show and judge it.
export type InitiativeSummary = {
  id: string
  slug: string
  title: string
  otherNames: string[]
  // The day Pint last looked at it
  checkedOn: string | null
  tagline: string | null
  description: string | null
  avatarUrl: string | null
  // Null when no Document read states it
  status: InitiativeStatus | null
  relevance: number | null
  startedOn: string | null
  targetOn: string | null
  endedOn: string | null
  plannedCost: number | null
  actualCost: number | null
  currency: string | null
  // The one entity the initiative belongs to
  entity: { id: string; name: string; slug: string }
  // The administration that launched it (stored)
  launchedBy: { id: string; name: string } | null
  // The administration in office when it was delivered or dropped (derived
  // from endedOn); null while it is still open
  endedUnder: { id: string; name: string } | null
  // The provisions it creates, changes or ends; they can belong to another entity
  provisions: Array<{
    id: string
    title: string
    slug: string
    effect: InitiativeEffect
    entity: { id: string; slug: string }
  }>
  // Every Figure of it, in display order
  figures: Figure[]
  // What it promised in extent, next to what came of it
  extents: Extent<Figure>[]
  verdict: DeliveryVerdict
}

// Initiatives that belong to an entity, most relevant first, then by title.
export async function getFilteredInitiatives(
  entityId: string,
  filters: {
    search?: string
    status?: InitiativeStatus
    /** The key of a Category: only Initiatives in it or below it. */
    category?: string
  }
): Promise<InitiativeSummary[]> {
  return loadInitiatives(
    and(
      eq(initiatives.entityId, entityId),
      filters.category
        ? inArray(initiatives.categoryId, await categoryAndBelow(filters.category))
        : undefined,
      filters.status && eq(initiatives.status, filters.status),
      filters.search ? matchesSearch(initiatives, filters.search) : undefined
    )!
  )
}

export type InitiativesSection = {
  total: number
  roots: SectionRoot[]
  /** One list per stage of delivery, each with its first few Initiatives. */
  stages: Record<DeliveryStage, Array<SectionItem & { dropped: boolean; targetOn: string | null; slip: DeliverySlip }>>
  figures: DeliveryFigures
  /** The entity's Administrations, oldest first, with the name of who led each. */
  terms: Array<{ id: string; leader: string | null; termStart: string; termEnd: string | null }>
  /** Every Initiative with a day to be placed on, most relevant first: the timeline's dots. */
  timeline: Array<{
    id: string
    slug: string
    title: string
    tagline: string | null
    root: { key: string; title: string } | null
    relevance: number | null
    standing: DeliveryStanding
    /** False while it is announced or planned. */
    begun: boolean
    firstNamedOn: string | null
    startedOn: string | null
    targetOn: string | null
    endedOn: string | null
    slip: DeliverySlip
    /** The days of its Changes, oldest first, without those dated only by when Pint saw them. */
    steps: string[]
  }>
}

// The overview's Initiatives section: the entity's Initiatives counted by root
// Category and sub-area, short lists by stage of delivery, and the timeline.
// Every Initiative of the entity is read once, for all of them: the page runs
// more queries at once than there are connections, so none is added here.
export async function getInitiativesSection(
  entityId: string,
  limit = 6
): Promise<InitiativesSection> {
  const [tree, ledTerms, rows] = await Promise.all([
    getCategoryTree(),
    db
      .select({
        id: administrations.id,
        termStart: administrations.termStart,
        termEnd: administrations.termEnd,
        leader: people.fullName,
      })
      .from(administrations)
      .leftJoin(
        members,
        and(
          eq(members.administrationId, administrations.id),
          inArray(members.roleType, ['mayor', 'president', 'governor'])
        )
      )
      .leftJoin(people, eq(people.id, members.personId))
      .where(eq(administrations.entityId, entityId))
      .orderBy(asc(administrations.termStart), asc(members.appointedAt)),
    db
      .select({
        id: initiatives.id,
        slug: initiatives.slug,
        title: initiatives.title,
        tagline: initiatives.tagline,
        categoryId: initiatives.categoryId,
        status: initiatives.status,
        relevance: initiatives.relevance,
        firstNamedOn: initiatives.firstNamedOn,
        startedOn: initiatives.startedOn,
        targetOn: initiatives.targetOn,
        endedOn: initiatives.endedOn,
        plannedCost: initiatives.plannedCost,
        actualCost: initiatives.actualCost,
      })
      .from(initiatives)
      .where(eq(initiatives.entityId, entityId))
      .orderBy(sql`${initiatives.relevance} desc nulls last`, asc(initiatives.title)),
  ])
  // One row per leader: of an Administration that changed it, the last one counts.
  const terms = [...new Map(ledTerms.map((a) => [a.id, a])).values()]
  const today = toIsoDate(new Date())
  const deliveryChanges = await loadDeliveryChanges(rows.map((row) => row.id))
  const slipOf = (row: { id: string; targetOn: string | null }) =>
    getDeliverySlip(row, deliveryChanges.get(row.id) ?? [])

  // direction: 1 for the earliest date first, -1 for the latest. No date sorts last.
  const list = (
    stage: DeliveryStage,
    dateOf: (row: (typeof rows)[number]) => string | null,
    direction: 1 | -1
  ) =>
    rows
      .filter((row) => getDeliveryStage(row, today) === stage)
      .map((row) => ({
        id: row.id,
        slug: row.slug,
        title: row.title,
        root: rootKeyOf(tree, row.categoryId),
        date: dateOf(row),
        dropped: row.status === 'dropped',
        targetOn: row.targetOn,
        slip: slipOf(row),
      }))
      .sort((a, b) => {
        if (a.date && b.date && a.date !== b.date) return direction * a.date.localeCompare(b.date)
        if (!a.date !== !b.date) return a.date ? -1 : 1
        return a.title.localeCompare(b.title)
      })
      .slice(0, limit)

  // The Administration in office: the last one to have started.
  const inOffice = terms.filter((a) => toIsoDate(a.termStart) <= today).at(-1)

  return {
    total: rows.length,
    roots: countByCategory(tree, rows.map((row) => row.categoryId)),
    figures: getDeliveryFigures(rows, inOffice ? toIsoDate(inOffice.termStart) : null, today),
    terms: terms.map((a) => ({
      id: a.id,
      leader: a.leader,
      termStart: toIsoDate(a.termStart),
      termEnd: a.termEnd ? toIsoDate(a.termEnd) : null,
    })),
    timeline: rows
      .filter((row) => row.startedOn ?? row.firstNamedOn ?? row.endedOn ?? row.targetOn)
      .map((row) => {
      const rootKey = rootKeyOf(tree, row.categoryId)
      const root = tree.find((c) => c.key === rootKey && c.parentId === null)
      return {
        id: row.id,
        slug: row.slug,
        title: row.title,
        tagline: row.tagline,
        root: root ? { key: root.key, title: root.title } : null,
        relevance: row.relevance,
        standing: getDeliveryStanding(row, today),
        begun: row.status !== 'announced' && row.status !== 'planned',
        firstNamedOn: row.firstNamedOn,
        startedOn: row.startedOn,
        targetOn: row.targetOn,
        endedOn: row.endedOn,
        slip: slipOf(row),
        steps: (deliveryChanges.get(row.id) ?? []).filter((c) => !c.seen).map((c) => c.date),
      }
    }),
    stages: {
      overdue: list('overdue', (row) => row.targetOn, 1),
      upcoming: list('upcoming', (row) => row.targetOn, 1),
      under_way: list('under_way', (row) => row.startedOn, -1),
      ended: list('ended', (row) => row.endedOn, -1),
    },
  }
}

// The initiative an address names, by the first characters of its id (see
// initiativePath), among the initiatives of the entity the address names.
// Null when that entity has none: an initiative is shown only under its own.
export async function getInitiativeByIdPrefix(
  idPrefix: string,
  entityId: string
): Promise<InitiativeSummary | null> {
  const [initiative] = await loadInitiatives(
    and(idStartsWith(initiatives.id, idPrefix), eq(initiatives.entityId, entityId))!
  )
  return initiative ?? null
}

// Initiatives that target a provision, whichever entity they belong to. This
// is how the State's funding effort shows up next to the Comune's works.
export async function getInitiativesByProvision(provisionId: string): Promise<InitiativeSummary[]> {
  const links = await db
    .select({ initiativeId: initiativeProvisions.initiativeId })
    .from(initiativeProvisions)
    .where(eq(initiativeProvisions.provisionId, provisionId))

  if (links.length === 0) return []
  return loadInitiatives(
    inArray(
      initiatives.id,
      links.map((l) => l.initiativeId)
    )
  )
}

async function loadInitiatives(where: SQL): Promise<InitiativeSummary[]> {
  const rows = await db
    .select({
      id: initiatives.id,
      slug: initiatives.slug,
      title: initiatives.title,
      otherNames: initiatives.otherNames,
      checkedOn: initiatives.checkedOn,
      tagline: initiatives.tagline,
      description: initiatives.description,
      avatarUrl: initiatives.avatarUrl,
      status: initiatives.status,
      relevance: initiatives.relevance,
      startedOn: initiatives.startedOn,
      targetOn: initiatives.targetOn,
      endedOn: initiatives.endedOn,
      plannedCost: initiatives.plannedCost,
      actualCost: initiatives.actualCost,
      currency: initiatives.currency,
      administrationId: initiatives.administrationId,
      entityId: entities.id,
      entityName: entities.name,
      entitySlug: entities.slug,
    })
    .from(initiatives)
    .innerJoin(entities, eq(initiatives.entityId, entities.id))
    .where(where)
    .orderBy(sql`${initiatives.relevance} desc nulls last`, asc(initiatives.title))

  if (rows.length === 0) return []

  const targets = await db
    .select({
      initiativeId: initiativeProvisions.initiativeId,
      effect: initiativeProvisions.effect,
      id: provisions.id,
      title: provisions.title,
      slug: provisions.slug,
      entityId: entities.id,
      entitySlug: entities.slug,
    })
    .from(initiativeProvisions)
    .innerJoin(provisions, eq(initiativeProvisions.provisionId, provisions.id))
    .innerJoin(entities, eq(provisions.entityId, entities.id))
    .where(
      inArray(
        initiativeProvisions.initiativeId,
        rows.map((r) => r.id)
      )
    )

  // Every administration of the entities involved, to name the one that
  // launched each initiative and work out the one in office when it ended.
  const terms = (
    await db
      .select({
        id: administrations.id,
        name: administrations.name,
        entityId: administrations.entityId,
        termStart: administrations.termStart,
        termEnd: administrations.termEnd,
      })
      .from(administrations)
      .where(inArray(administrations.entityId, [...new Set(rows.map((r) => r.entityId))]))
  ).map((a) => ({
    id: a.id,
    name: a.name,
    entityId: a.entityId,
    termStart: toIsoDate(a.termStart),
    termEnd: a.termEnd ? toIsoDate(a.termEnd) : null,
  }))

  const today = toIsoDate(new Date())
  const deliveryChanges = await loadDeliveryChanges(rows.map((row) => row.id))
  const figures = await getFigures('initiative', rows.map((row) => row.id))

  return rows.map((row) => {
    const launchedBy = terms.find((a) => a.id === row.administrationId) ?? null
    const endedUnder = getAdministrationInOffice(
      terms.filter((a) => a.entityId === row.entityId),
      row.endedOn
    )

    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      otherNames: row.otherNames,
      checkedOn: row.checkedOn,
      tagline: row.tagline,
      description: row.description,
      avatarUrl: row.avatarUrl,
      status: row.status,
      relevance: row.relevance,
      startedOn: row.startedOn,
      targetOn: row.targetOn,
      endedOn: row.endedOn,
      plannedCost: row.plannedCost,
      actualCost: row.actualCost,
      currency: row.currency,
      entity: { id: row.entityId, name: row.entityName, slug: row.entitySlug },
      launchedBy: launchedBy && { id: launchedBy.id, name: launchedBy.name },
      endedUnder: endedUnder && { id: endedUnder.id, name: endedUnder.name },
      provisions: targets
        .filter((t) => t.initiativeId === row.id)
        .map((t) => ({
          id: t.id,
          title: t.title,
          slug: t.slug,
          effect: t.effect,
          entity: { id: t.entityId, slug: t.entitySlug },
        })),
      figures: figures.get(row.id) ?? [],
      extents: getExtents(figures.get(row.id) ?? [], deliveryChanges.get(row.id) ?? []),
      verdict: getDeliveryVerdict(row, deliveryChanges.get(row.id) ?? [], figures.get(row.id) ?? [], today),
    }
  })
}

// What the delivery verdict reads of some initiatives' Changes, by initiative.
async function loadDeliveryChanges(ids: string[]): Promise<Map<string, Array<DeliveryChange & { seen: boolean }>>> {
  const rows = await db
    .select({
      targetId: changes.targetId,
      kind: changes.kind,
      field: changes.field,
      date: changes.date,
      oldValue: changes.oldValue,
      newValue: changes.newValue,
      seen: changes.seen,
    })
    .from(changes)
    .where(and(eq(changes.targetType, 'initiative'), inArray(changes.targetId, ids)))
    .orderBy(asc(changes.date), asc(changes.createdAt))
  const byInitiative = new Map<string, Array<DeliveryChange & { seen: boolean }>>()
  for (const { targetId, ...change } of rows) {
    byInitiative.set(targetId, [...(byInitiative.get(targetId) ?? []), change])
  }
  return byInitiative
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}
