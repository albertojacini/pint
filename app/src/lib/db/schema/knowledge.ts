import { pgTable, text, uuid, timestamp, date, jsonb, uniqueIndex, check } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { documents } from './sources'
import { ARTIFACT_TYPES, type ArtifactContent } from '../../domain/artifacts'

// ============================================================================
// KNOWLEDGE SUBSYSTEM (kno_)
// ============================================================================
// Domain definition: "Artifact" in GLOSSARY.md. One table of data particular
// to one Provision or Initiative (gov_record_artifacts), free in what it
// measures and shown as it is: facts, never analysis. Written only by applying
// `artifact` Edits, which hold its rules: the shape, the size, a Document
// behind every table (tooling/scripts/research/artifacts.mjs).

export const artifacts = pgTable(
  'kno_artifacts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // What the table is of, in the Entity's language. One per record and title.
    title: text('title').notNull(),
    description: text('description'),
    // How it is best drawn, a hint: series, values over periods (its column
    // `period`); breakdown, a whole by category; table, anything else.
    type: text('type', { enum: ARTIFACT_TYPES }).notNull(),
    // The declared columns, in order, and the rows, each an object with every
    // column's key: a number, a few words, or null where no Document says.
    content: jsonb('content').$type<ArtifactContent>().notNull(),
    // The day the data is as of.
    asOf: date('as_of').notNull(),
    // How the table was built from its Documents, so it can be checked.
    note: text('note').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [check('kno_artifacts_type_check', sql`${table.type} IN ('series', 'breakdown', 'table')`)]
)

// The Documents an Artifact's table was built from.
export const artifactSources = pgTable('kno_artifact_sources', {
  id: uuid('id').primaryKey().defaultRandom(),
  artifactId: uuid('artifact_id').notNull().references(() => artifacts.id, { onDelete: 'cascade' }),
  documentId: uuid('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  uniqueArtifactDocument: uniqueIndex('kno_artifact_sources_unique').on(table.artifactId, table.documentId),
}))
