'use server'

import { db } from '@/lib/db/client'
import { administrations, changes, initiatives, provisions } from '@/lib/db/schema'
import { and, asc, eq, inArray } from 'drizzle-orm'
import {
  buildTimeline,
  selectAround,
  type NamedTerm,
  type RecordPoint,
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

// A record an Entity's point belongs to, with what a page needs to name it.
export type PointRecord = {
  kind: 'provision' | 'initiative'
  id: string
  slug: string
  title: string
  relevance: number | null
  // Of an Initiative's costs
  currency: string | null
}

// How far from today, either way, a point still counts as recent or coming.
const WINDOW_DAYS = 180

// What changed lately in an Entity and what is planned or due soon, across
// the timelines of all its Provisions and Initiatives.
export async function getEntityPoints(entityId: string): Promise<{
  recent: RecordPoint<PointRecord>[]
  coming: RecordPoint<PointRecord>[]
}> {
  const today = new Date().toISOString().slice(0, 10)
  const [provisionRows, initiativeRows, terms] = await Promise.all([
    db
      .select({
        id: provisions.id,
        slug: provisions.slug,
        title: provisions.title,
        relevance: provisions.relevance,
        status: provisions.status,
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
        relevance: initiatives.relevance,
        currency: initiatives.currency,
        status: initiatives.status,
        firstNamedOn: initiatives.firstNamedOn,
        startedOn: initiatives.startedOn,
        targetOn: initiatives.targetOn,
        endedOn: initiatives.endedOn,
      })
      .from(initiatives)
      .where(eq(initiatives.entityId, entityId)),
    loadTerms(entityId),
  ])
  const [provisionChanges, initiativeChanges] = await Promise.all([
    loadChanges('provision', provisionRows.map((row) => row.id)),
    loadChanges('initiative', initiativeRows.map((row) => row.id)),
  ])
  const { recent, coming } = selectAround(
    [
      ...provisionRows.map((row) => ({
        ...row,
        kind: 'provision' as const,
        currency: null,
        over: row.status === 'ended' || (row.endsOn !== null && row.endsOn < today),
        points: buildTimeline({ kind: 'provision', ...row }, provisionChanges.get(row.id) ?? [], terms, today),
      })),
      ...initiativeRows.map((row) => ({
        ...row,
        kind: 'initiative' as const,
        over:
          row.status === 'delivered' ||
          row.status === 'dropped' ||
          (row.endedOn !== null && row.endedOn <= today),
        points: buildTimeline({ kind: 'initiative', ...row }, initiativeChanges.get(row.id) ?? [], terms, today),
      })),
    ],
    today,
    WINDOW_DAYS
  )
  const named = ({ record, point }: (typeof recent)[number]): RecordPoint<PointRecord> => ({
    record: {
      kind: record.kind,
      id: record.id,
      slug: record.slug,
      title: record.title,
      relevance: record.relevance,
      currency: record.currency,
    },
    point,
  })
  return { recent: recent.map(named), coming: coming.map(named) }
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
