import { pgTable, text, uuid, timestamp, jsonb, numeric, boolean, index } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { entities } from './government'

// ============================================================================
// SOURCES SUBSYSTEM (sou_)
// ============================================================================

export const publishers = pgTable('sou_publishers', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  description: text('description'),
  url: text('url'),
  feedUrl: text('feed_url'),
  publisherType: text('publisher_type', {
    enum: ['official', 'news', 'academic', 'social', 'open_data', 'gazette', 'administration', 'academia', 'organization', 'other']
  }).notNull(),
  language: text('language'),
  reliabilityScore: numeric('reliability_score'),
  reliabilityTier: text('reliability_tier', {
    enum: ['official', 'verified', 'unverified']
  }).notNull().default('unverified'),
  updateFrequency: text('update_frequency'),
  accessMethod: text('access_method'),
  isActive: boolean('is_active').notNull().default(true),
  coverage: jsonb('coverage').$type<Record<string, unknown>>().default({}),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
  // The Entity this Publisher is (its own pages); empty for one outside every
  // Entity.
  entityId: uuid('entity_id').references(() => entities.id, { onDelete: 'set null' }),
  // Hosts of its sites without "www." ("comune.milano.it"). A Document's
  // Publisher is the one whose host its address is on or under.
  hosts: text('hosts').array().notNull().default(sql`'{}'::text[]`),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  typeIdx: index('idx_sou_publishers_type').on(table.publisherType),
  activeIdx: index('idx_sou_publishers_active').on(table.isActive),
  reliabilityIdx: index('idx_sou_publishers_reliability').on(table.reliabilityScore),
  entityIdx: index('idx_sou_publishers_entity').on(table.entityId),
}))

// A Document: the text of one address as it was on the day it was fetched
// (GLOSSARY.md). A snapshot: a page whose text changes later is a new row and
// the old one stays, so whatever quotes a Document quotes text still stored.
// The Inventory's store writes these rows directly, not through Edits
// (tooling/scripts/inventory/store.mjs). Rows from before the Inventory (the
// seed's Artifact sources) have no text and no `obtained`.
export const documents = pgTable('sou_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  // Set from the address: the Publisher whose host it is on. Whether the
  // Document is an Entity's own follows from the Publisher's entity.
  publisherId: uuid('publisher_id').references(() => publishers.id, { onDelete: 'set null' }),
  url: text('url'),
  title: text('title'),
  // html, pdf or other for Documents the Inventory collects; the other values
  // are on older rows.
  documentType: text('document_type', {
    enum: ['article', 'pdf', 'html', 'post', 'gazette_issue', 'press_release', 'minutes', 'report', 'legislation', 'other']
  }).notNull(),
  // The extracted text: what a reader sees of the page, or the text of the PDF.
  text: text('text'),
  // sha256 of `text`. Change is detected on it, so a page that differs only in
  // markup is unchanged.
  contentHash: text('content_hash'),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }),
  // How it was obtained: fetched (by the store, as a browser), browser (read
  // through the user's browser), supplied (a file the user gave).
  obtained: text('obtained', { enum: ['fetched', 'browser', 'supplied'] }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  publisherIdx: index('idx_sou_documents_publisher').on(table.publisherId),
  typeIdx: index('idx_sou_documents_type').on(table.documentType),
  urlIdx: index('idx_sou_documents_url').on(table.url),
  urlFetchedIdx: index('idx_sou_documents_url_fetched').on(table.url, table.fetchedAt.desc()),
  contentHashIdx: index('idx_sou_documents_content_hash').on(table.contentHash),
}))
