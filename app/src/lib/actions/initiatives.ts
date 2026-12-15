'use server'

import { db } from '@/lib/db/client'
import {
  initiatives,
  initiativeProvisions,
  provisions,
  administrations,
  entities,
} from '@/lib/db/schema'
import { and, eq, inArray, desc, type SQL } from 'drizzle-orm'
import { idStartsWith } from '@/lib/utils'
import type { InitiativeEffect, InitiativeStatus } from '@/lib/domain/government'
import {
  getDeliveryVerdict,
  getAdministrationInOffice,
  type DeliveryVerdict,
} from '@/lib/domain/initiative-delivery'

// An initiative with everything a page needs to show and judge it.
export type InitiativeSummary = {
  id: string
  slug: string
  title: string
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
  verdict: DeliveryVerdict
}

// Initiatives that belong to an entity, most relevant first.
export async function getInitiativesByEntity(entityId: string): Promise<InitiativeSummary[]> {
  return loadInitiatives(eq(initiatives.entityId, entityId))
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
    .orderBy(desc(initiatives.relevance))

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
      verdict: getDeliveryVerdict(row, today),
    }
  })
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}
