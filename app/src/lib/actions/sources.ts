'use server'

import { db } from '@/lib/db/client'
import { recordDocuments, documents, publishers } from '@/lib/db/schema'
import { eq, desc } from 'drizzle-orm'
import type { RecordSource } from '@/lib/domain/record-sources'

// The Documents a Provision or an Initiative was found in, latest fetch first.
// Reads the product link table only (gov_record_documents), never the
// Inventory's staging tables.
export async function getRecordSources(
  record: { provisionId: string } | { initiativeId: string }
): Promise<RecordSource[]> {
  const where =
    'provisionId' in record
      ? eq(recordDocuments.provisionId, record.provisionId)
      : eq(recordDocuments.initiativeId, record.initiativeId)

  const rows = await db
    .select({
      id: documents.id,
      title: documents.title,
      url: documents.url,
      publisher: publishers.name,
      fetchedAt: documents.fetchedAt,
    })
    .from(recordDocuments)
    .innerJoin(documents, eq(recordDocuments.documentId, documents.id))
    .leftJoin(publishers, eq(documents.publisherId, publishers.id))
    .where(where)
    .orderBy(desc(documents.fetchedAt))

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    url: r.url,
    publisher: r.publisher,
    fetchedOn: r.fetchedAt ? r.fetchedAt.toISOString().slice(0, 10) : null,
  }))
}
