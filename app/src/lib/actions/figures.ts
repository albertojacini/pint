'use server'

import { db } from '@/lib/db/client'
import { documents, figures, publishers } from '@/lib/db/schema'
import { asc, eq, inArray } from 'drizzle-orm'
import type { Figure } from '@/lib/domain/figures'

// The Figures of some records of one kind, by record, in display order.
export async function getFigures(
  kind: 'provision' | 'initiative',
  ids: string[]
): Promise<Map<string, Figure[]>> {
  const recordId = kind === 'provision' ? figures.provisionId : figures.initiativeId
  const rows = await db
    .select({
      recordId,
      id: figures.id,
      label: figures.label,
      value: figures.value,
      unit: figures.unit,
      standing: figures.standing,
      day: figures.day,
      position: figures.position,
      documentId: figures.documentId,
      title: documents.title,
      url: documents.url,
      publisher: publishers.name,
    })
    .from(figures)
    .leftJoin(documents, eq(figures.documentId, documents.id))
    .leftJoin(publishers, eq(documents.publisherId, publishers.id))
    .where(inArray(recordId, ids))
    .orderBy(asc(figures.position), asc(figures.label), asc(figures.day))

  const byRecord = new Map<string, Figure[]>()
  for (const { recordId, documentId, title, url, publisher, ...figure } of rows) {
    const source = documentId ? { title, url, publisher } : null
    byRecord.set(recordId!, [...(byRecord.get(recordId!) ?? []), { ...figure, source }])
  }
  return byRecord
}
