/**
 * Knowledge Domain Seeder
 * Seeds knowledge subsystem: publishers, documents, artifacts, and their relationships,
 * the Documents Provisions and Initiatives were found in (gov_record_documents), and their Figures
 * Dependencies: provisions and initiatives
 */

import { loadData } from '../utils/data-loader.mjs'
import { logger } from '../utils/logger.mjs'
import { createHash } from 'node:crypto'
import { generateUUID } from '../utils/uuid.mjs'
import { checkArtifact } from '../../research/artifacts.mjs'
import { hasData, insertQuery } from '../utils/db-helpers.mjs'

/**
 * Seed knowledge domain
 * @param {import('pg').Client} client - PostgreSQL client
 * @param {import('@supabase/supabase-js').SupabaseClient} _supabase - Supabase client (unused)
 * @param {object} idMaps - ID mapping object for foreign key references
 */
export async function seedKnowledge(client, _supabase, idMaps) {
  // Load data dynamically
  const { sourcePublishers, sourceDocuments, artifacts } = await loadData('knowledge-data.mjs')
  const { figures } = await loadData('figures-data.mjs')

  // ===== SOURCE PUBLISHERS =====
  logger.startSection('source publishers')

  let publishersCount = 0

  if (await hasData(client, 'sou_publishers')) {
    logger.skipSection('Source Publishers')
  } else {
    for (const publisher of sourcePublishers) {
      // Use predefined ID if provided (e.g., Unknown Publisher), otherwise generate
      const id = publisher.id || generateUUID()

      await insertQuery(client, {
        table: 'sou_publishers',
        columns: [
          'id',
          'name',
          'description',
          'url',
          'publisher_type',
          'language',
          'reliability_score',
          'update_frequency',
          'access_method',
          'is_active',
          'entity_id',
          'hosts',
        ],
        values: [
          id,
          publisher.name,
          publisher.description || null,
          publisher.url || null,
          publisher.publisher_type,
          publisher.language || null,
          publisher.reliability_score || null,
          publisher.update_frequency || null,
          publisher.access_method || null,
          publisher.is_active !== undefined ? publisher.is_active : true,
          publisher.entity ? idMaps.lookup('entities', publisher.entity) : null,
          publisher.hosts ?? [],
        ],
      })

      publishersCount++
      idMaps.publishers.set(publisher.name, id)
    }

    logger.endSection('source publishers', publishersCount)
  }

  // ===== SOURCE DOCUMENTS =====
  logger.startSection('source documents')

  let documentsCount = 0
  let documentsSkipped = 0

  if (await hasData(client, 'sou_documents')) {
    logger.skipSection('Source Documents')
  } else {
    for (const doc of sourceDocuments) {
      // Look up publisher ID
      const publisherId = idMaps.publishers.get(doc.publisher)

      if (!publisherId) {
        logger.warning(`Skipping document "${doc.title}" - publisher not found: ${doc.publisher}`)
        documentsSkipped++
        continue
      }

      const id = generateUUID()

      await insertQuery(client, {
        table: 'sou_documents',
        columns: [
          'id',
          'publisher_id',
          'title',
          'url',
          'document_type',
          'text',
          'content_hash',
          'fetched_at',
          'obtained',
        ],
        values: [
          id,
          publisherId,
          doc.title,
          doc.url || null,
          doc.document_type || null,
          doc.text ?? null,
          // As the store hashes it: sha256 of the extracted text.
          doc.text ? createHash('sha256').update(doc.text).digest('hex') : null,
          doc.fetchedOn ?? null,
          doc.obtained ?? null,
        ],
      })

      // The records found in it: their sources.
      for (const [kind, titles] of Object.entries(doc.sources ?? {})) {
        const column = { provisions: 'provision_id', initiatives: 'initiative_id' }[kind]
        for (const title of titles) {
          await insertQuery(client, {
            table: 'gov_record_documents',
            columns: ['id', column, 'document_id'],
            values: [generateUUID(), idMaps.lookup(kind, title), id],
          })
        }
      }

      documentsCount++
      idMaps.documents.set(doc.title, id)
    }

    if (documentsSkipped > 0) {
      logger.warning(`Skipped ${documentsSkipped} documents due to missing dependencies`)
    }

    // The Changes they show
    for (const [changeId, titles] of idMaps.changes) {
      for (const title of titles) {
        await insertQuery(client, {
          table: 'gov_change_documents',
          columns: ['id', 'change_id', 'document_id'],
          values: [generateUUID(), changeId, idMaps.lookup('documents', title)],
        })
      }
    }

    logger.endSection('source documents', documentsCount)
  }

  // ===== FIGURES =====
  logger.startSection('figures')

  if (await hasData(client, 'gov_figures')) {
    logger.skipSection('Figures')
  } else {
    for (const figure of figures) {
      await insertQuery(client, {
        table: 'gov_figures',
        columns: ['id', 'provision_id', 'initiative_id', 'label', 'value', 'unit', 'standing', 'day', 'position', 'document_id'],
        values: [
          generateUUID(),
          figure.provision ? idMaps.lookup('provisions', figure.provision) : null,
          figure.initiative ? idMaps.lookup('initiatives', figure.initiative) : null,
          figure.label,
          figure.value,
          figure.unit,
          figure.standing,
          figure.day ?? null,
          figure.position,
          figure.document ? idMaps.lookup('documents', figure.document) : null,
        ],
      })
    }

    logger.endSection('figures', figures.length)
  }

  // ===== ARTIFACTS =====
  logger.startSection('artifacts')

  if (await hasData(client, 'kno_artifacts')) {
    logger.skipSection('Artifacts')
  } else {
    for (const { provision, initiative, documents, ...artifact } of artifacts) {
      checkArtifact(artifact)
      const id = generateUUID()
      await insertQuery(client, {
        table: 'kno_artifacts',
        columns: ['id', ...Object.keys(artifact)],
        values: [id, ...Object.values(artifact)],
      })
      // The record it belongs to, and the Documents it was built from
      await insertQuery(client, {
        table: 'gov_record_artifacts',
        columns: ['id', 'provision_id', 'initiative_id', 'artifact_id'],
        values: [
          generateUUID(),
          provision ? idMaps.lookup('provisions', provision) : null,
          initiative ? idMaps.lookup('initiatives', initiative) : null,
          id,
        ],
      })
      for (const title of documents) {
        await insertQuery(client, {
          table: 'kno_artifact_sources',
          columns: ['id', 'artifact_id', 'document_id'],
          values: [generateUUID(), id, idMaps.lookup('documents', title)],
        })
      }
    }

    logger.endSection('artifacts', artifacts.length)
  }

  return idMaps
}
