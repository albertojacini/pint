'use server'

import { db } from '@/lib/db/client'
import { administrations, changes, initiatives, provisions } from '@/lib/db/schema'
import { and, asc, eq, inArray } from 'drizzle-orm'
import {
  buildTimeline,
  type NamedTerm,
  type TimelineChange,
  type TimelinePoint,
} from '@/lib/domain/timeline'

// A Provision's or an Initiative's timeline: its lifecycle dates and its
// Changes, oldest first.
export async function getRecordTimeline(
  record: { provisionId: string } | { initiativeId: string }
): Promise<TimelinePoint[]> {
  const today = new Date().toISOString().slice(0, 10)
  if ('provisionId' in record) {
    const [row] = await db.select().from(provisions).where(eq(provisions.id, record.provisionId))
    const [recordChanges, terms] = await Promise.all([
      loadChanges('provision', [row.id]),
      loadTerms(row.entityId),
    ])
    return buildTimeline({ kind: 'provision', ...row }, recordChanges.get(row.id) ?? [], terms, today)
  }
  const [row] = await db.select().from(initiatives).where(eq(initiatives.id, record.initiativeId))
  const [recordChanges, terms] = await Promise.all([
    loadChanges('initiative', [row.id]),
    loadTerms(row.entityId),
  ])
  return buildTimeline({ kind: 'initiative', ...row }, recordChanges.get(row.id) ?? [], terms, today)
}

// The Changes of some records of one kind, by record.
async function loadChanges(
  targetType: 'provision' | 'initiative',
  ids: string[]
): Promise<Map<string, TimelineChange[]>> {
  const rows = await db
    .select({
      targetId: changes.targetId,
      id: changes.id,
      kind: changes.kind,
      date: changes.date,
      type: changes.type,
      seen: changes.seen,
      description: changes.description,
      field: changes.field,
      oldValue: changes.oldValue,
      newValue: changes.newValue,
      initiative: initiatives.title,
    })
    .from(changes)
    .leftJoin(initiatives, eq(changes.initiativeId, initiatives.id))
    .where(and(eq(changes.targetType, targetType), inArray(changes.targetId, ids)))
    .orderBy(asc(changes.date), asc(changes.createdAt))

  const byRecord = new Map<string, TimelineChange[]>()
  for (const { targetId, type, ...change } of rows) {
    byRecord.set(targetId, [...(byRecord.get(targetId) ?? []), { ...change, planned: type === 'planned' }])
  }
  return byRecord
}

async function loadTerms(entityId: string): Promise<NamedTerm[]> {
  const rows = await db
    .select({
      id: administrations.id,
      name: administrations.name,
      termStart: administrations.termStart,
      termEnd: administrations.termEnd,
    })
    .from(administrations)
    .where(eq(administrations.entityId, entityId))
  return rows.map((a) => ({
    id: a.id,
    name: a.name,
    termStart: a.termStart.toISOString().slice(0, 10),
    termEnd: a.termEnd ? a.termEnd.toISOString().slice(0, 10) : null,
  }))
}
