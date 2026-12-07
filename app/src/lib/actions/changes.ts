'use server'

import { db } from '@/lib/db/client'
import { changes, events, provisions, administrations, initiatives, provisionTypes, provisionTypeAssocs } from '@/lib/db/schema'
import { eq, desc, and, or, inArray } from 'drizzle-orm'

export interface ChangeWithContext {
  id: string
  description: string | null
  createdAt: Date
  date: Date | null
  relevance: number | null
  type: string // 'actual' | 'planned'
  targetType: string
  targetId: string
  targetTitle: string | null
  targetProvisionTypes: string[] // provision type codes (taxation, ownership, etc.)
  eventId: string | null
  eventTitle: string | null
  eventType: string | null
  // The initiative that produced the change, when there is one
  initiativeTitle: string | null
}

/**
 * Get all changes related to an entity:
 * - Changes targeting provisions owned by the entity
 * - Changes targeting the entity itself
 * - Changes targeting administrations of this entity
 */
export async function getChangesByEntity(entityId: string): Promise<ChangeWithContext[]> {
  // First, get all provision IDs for this entity
  const entityProvisions = await db
    .select({ id: provisions.id })
    .from(provisions)
    .where(eq(provisions.entityId, entityId))

  const provisionIds = entityProvisions.map((p) => p.id)

  // Get all administration IDs for this entity
  const entityAdministrations = await db
    .select({ id: administrations.id })
    .from(administrations)
    .where(eq(administrations.entityId, entityId))

  const administrationIds = entityAdministrations.map((a) => a.id)

  // Build conditions for the changes query
  const conditions = []

  // Changes targeting provisions of this entity
  if (provisionIds.length > 0) {
    conditions.push(
      and(eq(changes.targetType, 'provision'), inArray(changes.targetId, provisionIds))
    )
  }

  // Changes targeting the entity itself
  conditions.push(and(eq(changes.targetType, 'entity'), eq(changes.targetId, entityId)))

  // Changes targeting administrations of this entity
  if (administrationIds.length > 0) {
    conditions.push(
      and(eq(changes.targetType, 'administration'), inArray(changes.targetId, administrationIds))
    )
  }

  if (conditions.length === 0) {
    return []
  }

  // Query changes with event context
  const result = await db
    .select({
      id: changes.id,
      description: changes.description,
      createdAt: changes.createdAt,
      date: changes.date,
      relevance: changes.relevance,
      type: changes.type,
      targetType: changes.targetType,
      targetId: changes.targetId,
      eventId: events.id,
      eventTitle: events.title,
      eventType: events.type,
      initiativeTitle: initiatives.title,
    })
    .from(changes)
    .leftJoin(events, eq(changes.eventId, events.id))
    .leftJoin(initiatives, eq(changes.initiativeId, initiatives.id))
    .where(or(...conditions))
    .orderBy(desc(changes.date))

  // Enrich with target titles and provision types
  const enrichedChanges: ChangeWithContext[] = await Promise.all(
    result.map(async (change) => {
      let targetTitle: string | null = null
      let targetProvisionTypes: string[] = []

      if (change.targetType === 'provision') {
        const [provision] = await db
          .select({ title: provisions.title })
          .from(provisions)
          .where(eq(provisions.id, change.targetId))
          .limit(1)
        targetTitle = provision?.title || null

        // Fetch types for this provision
        const types = await db
          .select({ code: provisionTypes.code })
          .from(provisionTypeAssocs)
          .innerJoin(provisionTypes, eq(provisionTypeAssocs.typeId, provisionTypes.id))
          .where(eq(provisionTypeAssocs.provisionId, change.targetId))

        targetProvisionTypes = types.map(t => t.code)
      }

      return {
        ...change,
        targetTitle,
        targetProvisionTypes,
      }
    })
  )

  return enrichedChanges
}

/**
 * Get all changes for a specific provision
 */
export async function getChangesByProvision(provisionId: string): Promise<ChangeWithContext[]> {
  const result = await db
    .select({
      id: changes.id,
      description: changes.description,
      createdAt: changes.createdAt,
      date: changes.date,
      relevance: changes.relevance,
      type: changes.type,
      targetType: changes.targetType,
      targetId: changes.targetId,
      eventId: events.id,
      eventTitle: events.title,
      eventType: events.type,
      initiativeTitle: initiatives.title,
    })
    .from(changes)
    .leftJoin(events, eq(changes.eventId, events.id))
    .leftJoin(initiatives, eq(changes.initiativeId, initiatives.id))
    .where(
      and(
        eq(changes.targetType, 'provision'),
        eq(changes.targetId, provisionId)
      )
    )
    .orderBy(desc(changes.date))

  // Enrich with provision title and types
  const enrichedChanges: ChangeWithContext[] = await Promise.all(
    result.map(async (change) => {
      const [provision] = await db
        .select({ title: provisions.title })
        .from(provisions)
        .where(eq(provisions.id, change.targetId))
        .limit(1)

      const targetTitle = provision?.title || null

      // Fetch types for this provision
      const types = await db
        .select({ code: provisionTypes.code })
        .from(provisionTypeAssocs)
        .innerJoin(provisionTypes, eq(provisionTypeAssocs.typeId, provisionTypes.id))
        .where(eq(provisionTypeAssocs.provisionId, change.targetId))

      const targetProvisionTypes = types.map(t => t.code)

      return {
        ...change,
        targetTitle,
        targetProvisionTypes,
      }
    })
  )

  return enrichedChanges
}
