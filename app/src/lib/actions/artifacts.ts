'use server'

import { db } from '@/lib/db/client'
import { artifacts, artifactSources, documents, publishers, recordArtifacts } from '@/lib/db/schema'
import { asc, eq, inArray } from 'drizzle-orm'
import type { Artifact } from '@/lib/domain/artifacts'

// The Artifacts of a Provision or an Initiative, by title, each with the
// Documents its table was built from.
export async function getArtifacts(
  record: { provisionId: string } | { initiativeId: string }
): Promise<Artifact[]> {
  const rows = await db
    .select({
      id: artifacts.id,
      title: artifacts.title,
      description: artifacts.description,
      type: artifacts.type,
      content: artifacts.content,
      asOf: artifacts.asOf,
      note: artifacts.note,
    })
    .from(recordArtifacts)
    .innerJoin(artifacts, eq(recordArtifacts.artifactId, artifacts.id))
    .where(
      'provisionId' in record
        ? eq(recordArtifacts.provisionId, record.provisionId)
        : eq(recordArtifacts.initiativeId, record.initiativeId)
    )
    .orderBy(asc(artifacts.title))

  const sources = await db
    .select({
      artifactId: artifactSources.artifactId,
      id: documents.id,
      title: documents.title,
      url: documents.url,
      publisher: publishers.name,
    })
    .from(artifactSources)
    .innerJoin(documents, eq(artifactSources.documentId, documents.id))
    .leftJoin(publishers, eq(documents.publisherId, publishers.id))
    .where(inArray(artifactSources.artifactId, rows.map((row) => row.id)))
    .orderBy(asc(documents.title))

  return rows.map((row) => ({
    ...row,
    sources: sources.filter((s) => s.artifactId === row.id).map(({ artifactId: _, ...source }) => source),
  }))
}
