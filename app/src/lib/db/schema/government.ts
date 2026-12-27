import type { ProvisionIconSpec } from '../../icons/spec'
import {
  pgTable,
  text,
  uuid,
  timestamp,
  date,
  integer,
  bigint,
  numeric,
  boolean,
  unique,
  uniqueIndex,
  index,
  jsonb,
  check,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { ideas } from './policies'
import { categories } from './taxonomy'
import { events } from './events'
import { artifacts } from './knowledge'
import { documents } from './sources'
import {
  PROVISION_STATUSES,
  INITIATIVE_STATUSES,
  INITIATIVE_EFFECTS,
  CHANGE_KINDS,
  FIGURE_STANDINGS,
} from '../../domain/government'

// ============================================================================
// GOVERNMENT SUBSYSTEM (gov_)
// ============================================================================

// Territory
export const entities = pgTable('gov_entities', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  nativeName: text('native_name'),
  language: text('language').notNull(), // BCP 47 language tag
  slug: text('slug').notNull(),
  description: text('description'),
  avatarUrl: text('avatar_url'),
  type: text('type', {
    enum: ['neighborhood', 'district', 'borough', 'city', 'region', 'country', 'supranational'],
  }).notNull(),
  population: integer('population'),
  scoreInnovation: integer('score_innovation'),
  scoreSustainability: integer('score_sustainability'),
  scoreImpact: integer('score_impact'),
  essentialStats: jsonb('essential_stats').$type<{
    area?: number
    density?: number
    gdpPerCapita?: number
    unemploymentRate?: number
    povertyRate?: number
  }>(),
  performanceIndicators: jsonb('performance_indicators').$type<{
    innovation?: {
      overall: number // 0-10
      subcategories?: Array<{
        name: string
        score: number // 0-10
      }>
    }
    sustainability?: {
      overall: number // 0-10
      subcategories?: Array<{
        name: string
        score: number // 0-10
      }>
    }
    impact?: {
      overall: number // 0-10
      subcategories?: Array<{
        name: string
        score: number // 0-10
      }>
    }
  }>(),
  communityMetrics: jsonb('community_metrics').$type<{
    userSatisfaction?: {
      overall: number // 0-10
      responsesCount: number
    }
    activeProjects?: number
    communityEngagement?: {
      totalUsers: number
      activeContributors: number
    }
    surveys?: Array<{
      title: string
      score: number // 0-10
      responses: number
    }>
  }>(),
  financialOverview: jsonb('financial_overview').$type<{
    currency: string // e.g. "EUR"
    unit: string // e.g. "millions"
    years: Array<{
      year: number
      type: 'actual' | 'forecast'
      items: Array<{
        type: 'revenue' | 'expense'
        amount: number
        label: string
      }>
    }>
  }>(),
  sectionInsights: jsonb('section_insights').$type<{
    politics?: string
    administration?: string
    financials?: string
    events?: string
    performanceIndicators?: string
    community?: string
  }>(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export const entityRelations = pgTable(
  'gov_entity_relations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entityId: uuid('entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    relatedEntityId: uuid('related_entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    relationshipType: text('relationship_type').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('gov_entity_relations_unique').on(
      table.entityId,
      table.relatedEntityId,
      table.relationshipType
    ),
  ]
)

// Leadership
export const people = pgTable('gov_people', {
  id: uuid('id').primaryKey().defaultRandom(),
  fullName: text('full_name').notNull(),
  avatarUrl: text('avatar_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export const administrations = pgTable('gov_administrations', {
  id: uuid('id').primaryKey().defaultRandom(),
  entityId: uuid('entity_id')
    .notNull()
    .references(() => entities.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  termStart: timestamp('term_start', { withTimezone: true }).notNull(),
  termEnd: timestamp('term_end', { withTimezone: true }),
  status: text('status', { enum: ['active', 'historical', 'upcoming'] }).notNull(),
  description: text('description'),
  councilComposition: jsonb('council_composition').$type<
    Array<{
      party: string
      seats: number
      color: string
    }>
  >(),
  electionData: jsonb('election_data').$type<{
    electionDate?: string
    turnout?: number
    nextElection?: string
    results?: Array<{
      candidate: string
      coalition: string
      percentage: number
      color: string
    }>
  }>(),
  extraMetadata: jsonb('extra_metadata').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export const members = pgTable('gov_members', {
  id: uuid('id').primaryKey().defaultRandom(),
  administrationId: uuid('administration_id')
    .notNull()
    .references(() => administrations.id, { onDelete: 'cascade' }),
  personId: uuid('person_id')
    .notNull()
    .references(() => people.id, { onDelete: 'cascade' }),
  roleType: text('role_type', {
    enum: ['mayor', 'councilor', 'minister', 'president', 'governor', 'member'],
  }).notNull(),
  roleTitle: text('role_title'),
  icon: text('icon'),
  party: text('party'),
  appointedAt: timestamp('appointed_at', { withTimezone: true }).notNull(),
  leftAt: timestamp('left_at', { withTimezone: true }),
  status: text('status', { enum: ['active', 'historical'] }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

// ============================================================================
// PROVISIONS
// ============================================================================
// Domain definition: "Provision" in GLOSSARY.md.
// ============================================================================

// Evaluation Summary Widget Types
// These types define the structure of the console JSONB field
// which powers the provision detail page header console.

type ConfidenceLevel = 'high' | 'medium' | 'low' | 'none'
type TrendDirection = 'up' | 'down' | 'stable'

export type ScoreWidget = {
  type: 'score'
  value: number // 1-10
  maxValue?: number // default 10
  trend?: TrendDirection
  label?: string // e.g., "Funziona"
  confidence: ConfidenceLevel
}

export type ImpactWidget = {
  type: 'impact'
  balance: number // -1 (all losers) to +1 (all winners), 0 = neutral
  winners: Array<{ group: string; detail?: string }>
  losers: Array<{ group: string; detail?: string }>
  confidence: ConfidenceLevel
}

export type FinancialWidget = {
  type: 'financial'
  value: string // e.g., "€24M", "-€5M"
  label: string // e.g., "netto/anno", "costo/anno"
  isPositive: boolean // for color coding
  trend?: TrendDirection
  confidence: ConfidenceLevel
}

export type SentimentWidget = {
  type: 'sentiment'
  score: number // 0-100 percentage support
  label?: string // e.g., "Supporto misto"
  confidence: ConfidenceLevel
}

export type ActivityWidget = {
  type: 'activity'
  changesCount: number
  period: string // e.g., "ultimo anno", "ultimi 6 mesi"
  trend?: 'increasing' | 'decreasing' | 'stable'
  confidence: ConfidenceLevel
}

export type DataConfidenceWidget = {
  type: 'dataConfidence'
  level: ConfidenceLevel
  coverage: number // 0-100 percentage of data available
  label?: string // e.g., "Dati parziali"
}

export type StakeholderItem = {
  group: string // e.g., "Residenti", "Pendolari"
  impact: 'positive' | 'negative' | 'neutral' | 'mixed'
  size?: 'large' | 'medium' | 'small' // affected population size
  detail?: string // brief explanation
}

export type StakeholdersWidget = {
  type: 'stakeholders'
  items: StakeholderItem[]
  confidence: ConfidenceLevel
}

export type ProposalItem = {
  label: string // freeform label (e.g., "Rimuovere", "Estendere orari", "Aumentare tariffa")
  description: string // what the proposal suggests
  support: number // support count
  oppose: number // oppose count
}

export type ProposalsWidget = {
  type: 'proposals'
  items: ProposalItem[]
  confidence: ConfidenceLevel
}

export type CommunityWidget = {
  type: 'community'
  followers: number // people tracking this provision
  rating: number // average rating 1-5
  ratingsCount: number // number of ratings
  commentsCount: number // discussions/comments count
}

export type IdeasWidget = {
  type: 'ideas'
  items: Array<{
    title: string
    description?: string
  }>
}

export type EvaluationSummary = {
  effectiveness?: ScoreWidget
  impact?: ImpactWidget
  financial?: FinancialWidget
  sentiment?: SentimentWidget
  activity?: ActivityWidget
  dataConfidence?: DataConfidenceWidget
  stakeholders?: StakeholdersWidget
  proposals?: ProposalsWidget
  community?: CommunityWidget
  ideas?: IdeasWidget
}

export const provisionTypes = pgTable('gov_provision_types', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: text('code').notNull().unique(),
  label: text('label').notNull(),
  description: text('description'),
  icon: text('icon'),
  color: text('color'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

export const provisions = pgTable('gov_provisions', {
  id: uuid('id').primaryKey().defaultRandom(),
  entityId: uuid('entity_id')
    .notNull()
    .references(() => entities.id, { onDelete: 'cascade' }),
  // Parent relationship for flexible hierarchy (use tags for classification)
  parentId: uuid('parent_id').references((): any => provisions.id, { onDelete: 'set null' }),
  // title: in the entity's language, without the entity's name ("Metropolitana",
  // not "Metropolitana di Milano"). It names the thing, never the effort or the
  // procedure to get it ("Licenze taxi", not "Richiesta licenza taxi"). An
  // instrument takes a generic noun; its brand name is an alias ("Zona a basse
  // emissioni", alias "Area B"). As short as it can be while unambiguous within
  // the entity ("Rimozione forzata", not "Rimozione forzata dei veicoli").
  title: text('title').notNull(),
  slug: text('slug').notNull(),
  tagline: text('tagline'),
  // description: Factual snapshot of the provision in a single dense paragraph.
  // LANGUAGE: Native language of the parent entity (e.g., Italian for Milan).
  // FORMAT: Single paragraph, no headers. Use **bold** for key concepts/names,
  // *italics* for values and specifics (amounts, percentages, place names).
  // CONTENT: What it is, how it works, historical context, objectives, key results.
  // A number in it is also in a structured field: a column, or one of the
  // Provision's Figures (gov_figures). ~100-150 words.
  // NOTE: This is descriptive (WHAT), not evaluative (HOW WELL) - use analysis for evaluation.
  description: text('description'),
  // icon: how the Provision is drawn at 16-96px, as a spec built from the
  // vocabulary in src/lib/icons/vocabulary.mjs:
  //   { mark: { glyph } | { text }, badge?: { glyph } | { text }, tone?: '#rrggbb' } | { logo }
  // No color is stored: the tile takes its root Category's color, so a
  // re-categorised Provision recolours by itself (tone only for a thing known
  // by its own color, like a metro line). Null until Enrichment sets it,
  // through an Edit. Drawn by components/provisions/provision-icon.tsx.
  icon: jsonb('icon').$type<ProvisionIconSpec>(),
  // planned: announced, not yet in place; active: in place; suspended: in place
  // but not applied for now; ended: no longer in place (a repealed regulation,
  // a sold stake, a finished happening).
  // Must agree with starts_on / ends_on: planned means starts_on is null or in
  // the future, ended means ends_on is in the past. Seeding checks this.
  // Null when no Document read states it: nothing is assumed.
  status: text('status', { enum: PROVISION_STATUSES }),
  // How much of the Entity's public life it takes up (GLOSSARY.md,
  // "Relevance"): 1 to 4, 4 the most, relative to the Entity. Judged by
  // Enrichment's rubric and set through an Edit; kept when the Provision ends.
  // Null until judged. Shown as order and size, never as a number.
  relevance: integer('relevance'),
  ideaId: uuid('idea_id').references(() => ideas.id, { onDelete: 'set null' }),
  // The Provision's place in the tree of policy areas: the deepest Category
  // that holds all of it. Null until enrichment sets it.
  categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
  // The period citizens live with the provision (e.g. the two weeks of the Winter
  // Olympics), never the time spent preparing or building it: that belongs to an
  // initiative. Null means no bound on that side. Used for timeline/chart display.
  startsOn: date('starts_on'),
  endsOn: date('ends_on'),
  // ============================================================================
  // DERIVED DISPLAY FIELDS
  // Pre-computed fields optimized for UI rendering. These fields synthesize data
  // from source tables (artifacts, events) into display-ready formats.
  // Regenerated by enrichment pipelines; do not edit manually.
  // ============================================================================
  // analysis: DERIVED DISPLAY FIELD. Q&A format evaluation synthesized from artifacts.
  // LANGUAGE: Native language of parent entity. FORMAT: Markdown, max 2 lines per Q&A.
  // Focuses on evaluative insights (HOW WELL), not description (WHAT).
  // Template questions (include only where data available):
  // **Is it working?** **Who wins, who loses?** **What's the financial picture?**
  // **How does it compare?** **What's changing?** **What do citizens say?**
  // **What's debated?** **Should it be changed/removed?** **What are the alternatives?**
  analysis: text('analysis'),
  // console: Widget-based evaluation dashboard for the provision detail header.
  // Aggregates analysis from multiple sources into typed widgets (score, impact,
  // financial, sentiment, etc.). All widgets optional. See EvaluationSummary type.
  console: jsonb('console').$type<EvaluationSummary>(),

  // Metadata fields
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export const provisionTypeAssocs = pgTable(
  'gov_provision_type_assocs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    provisionId: uuid('provision_id')
      .notNull()
      .references(() => provisions.id, { onDelete: 'cascade' }),
    typeId: uuid('type_id')
      .notNull()
      .references(() => provisionTypes.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('gov_provision_type_assocs_unique').on(table.provisionId, table.typeId),
  ]
)

// ============================================================================
// INITIATIVES
// ============================================================================
// Domain definition: "Initiative" in GLOSSARY.md.
//
// administration_id is the administration that launched it: the one in office
// on first_named_on, the day the administration itself first named the end
// state, whether or not an act had committed the entity to it yet. Applying an
// Edit of first_named_on sets it. Null when that day is unknown or predates
// the tracked administrations.
//
// target_on and planned_cost are the commitment as it stands today, not the
// first promise: a postponed deadline or a revised cost replaces them.
//
// "Overdue", "late", "over budget" and "reduced" are not stored: they are computed
// from the dates and costs below, its Changes and its Figures by getDeliveryVerdict
// (lib/domain/initiative-delivery.ts).
// The administration that delivered or dropped an initiative is not stored
// either: it is the one in office on ended_on.
// ============================================================================
export const initiatives = pgTable(
  'gov_initiatives',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entityId: uuid('entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    administrationId: uuid('administration_id').references(() => administrations.id, {
      onDelete: 'set null',
    }),
    // title: in the entity's language, without the entity's name. It names the
    // effort, never the thing it leaves behind: an action noun and its object
    // ("Prolungamento M1 a Baggio", "Nuovo affidamento della sosta
    // regolamentata"), where the provision is "Linea M1" or "Sosta
    // regolamentata". "Nuovo ..." is action enough ("Nuovo Stadio San Siro").
    // A programme's brand name is an alias ("Milano cambia con M4"). No year
    // and no phase number, unless two initiatives of the entity differ only by
    // it. As short as it can be while unambiguous within the entity.
    title: text('title').notNull(),
    slug: text('slug').notNull(),
    // tagline: one line saying what the entity does and toward what end state.
    tagline: text('tagline'),
    // description: Factual snapshot in the entity's native language, same format
    // as gov_provisions.description (single paragraph, **bold** / *italics*).
    // CONTENT: what the entity itself does (approves, funds, builds, tenders,
    // sells), toward what end state, with whom, and where it stands, with the
    // date that standing refers to. The thing it leaves behind is described on
    // the provision. Whether it is late or over budget is computed, never written.
    description: text('description'),
    avatarUrl: text('avatar_url'),
    // announced: the Administration named the end state, no act commits the
    // entity to it yet; planned: committed to, work not started; in_progress:
    // under way; delivered: end state reached; dropped: abandoned before
    // delivery. Null when no Document read states it: nothing is assumed.
    status: text('status', { enum: INITIATIVE_STATUSES }),
    // 1 to 4, as gov_provisions.relevance; kept when it is delivered or dropped.
    relevance: integer('relevance'),
    // The Initiative's own place in the tree of policy areas, as on
    // gov_provisions.category_id. Null when not known.
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
    // The day the Administration itself first named the end state (GLOSSARY.md,
    // "Initiative"), when a Document read states it. Null when unknown.
    firstNamedOn: date('first_named_on'),
    // started_on: when work began: the first day of works on site or, for an
    // effort with no works (a tender, a sale, a regulation), the day its
    // procedure opened. Null while planned.
    // target_on: the deadline the entity is committed to today: the one the
    // most recent source of the highest tier gives. A postponement replaces
    // it. Null when none is stated.
    // ended_on: the day it was delivered (the end state reached: opened to the
    // public, in force, signed) or dropped (the act that abandoned it).
    startedOn: date('started_on'),
    targetOn: date('target_on'),
    endedOn: date('ended_on'),
    // Costs are the owning entity's share only, in whole units of currency
    // (ISO 4217, e.g. 'EUR'): what other entities, the State or private
    // parties pay is left out. planned_cost is the share the entity is
    // committed to today: the latest act that set or changed it, so a revision
    // replaces it. actual_cost is the final figure, or spending to date while
    // still open.
    plannedCost: bigint('planned_cost', { mode: 'number' }),
    actualCost: bigint('actual_cost', { mode: 'number' }),
    currency: text('currency'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('gov_initiatives_entity_slug_unique').on(table.entityId, table.slug),
    index('idx_gov_initiatives_administration_id').on(table.administrationId),
    index('idx_gov_initiatives_category_id').on(table.categoryId),
  ]
)

// Initiative-Provision junction: the provisions an initiative targets.
// effect 'creates': the initiative brings the provision into existence (e.g. a new
// metro line); 'changes': it reforms an existing one (e.g. extending a congestion
// charge); 'ends': it removes it (e.g. repealing a regulation, selling a stake).
// An initiative can have no row here, and can target a provision of another
// entity: that is how the initiatives of two entities on the same thing are related.
export const initiativeProvisions = pgTable(
  'gov_initiative_provisions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    initiativeId: uuid('initiative_id')
      .notNull()
      .references(() => initiatives.id, { onDelete: 'cascade' }),
    provisionId: uuid('provision_id')
      .notNull()
      .references(() => provisions.id, { onDelete: 'cascade' }),
    effect: text('effect', { enum: INITIATIVE_EFFECTS }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('gov_initiative_provisions_unique').on(table.initiativeId, table.provisionId),
    index('idx_gov_initiative_provisions_provision_id').on(table.provisionId),
  ]
)

// Record-Document junction: the Documents a Provision or an Initiative was
// found in, shown as its sources. Evidence, not a claim: written directly by
// the Inventory's store (tooling/scripts/inventory/store.mjs) whenever a
// Mention is attached to an accepted Candidate that has a record, never
// through an Edit. Each row is for one record, a Provision or an Initiative.
export const recordDocuments = pgTable(
  'gov_record_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    provisionId: uuid('provision_id').references(() => provisions.id, { onDelete: 'cascade' }),
    initiativeId: uuid('initiative_id').references(() => initiatives.id, { onDelete: 'cascade' }),
    documentId: uuid('document_id')
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('gov_record_documents_provision_unique')
      .on(table.provisionId, table.documentId)
      .where(sql`${table.provisionId} IS NOT NULL`),
    uniqueIndex('gov_record_documents_initiative_unique')
      .on(table.initiativeId, table.documentId)
      .where(sql`${table.initiativeId} IS NOT NULL`),
    index('idx_gov_record_documents_document_id').on(table.documentId),
    check('gov_record_documents_one_record', sql`num_nonnulls(${table.provisionId}, ${table.initiativeId}) = 1`),
  ]
)

// The record an Artifact belongs to: a Provision or an Initiative, exactly
// one. A record can have several Artifacts.
export const recordArtifacts = pgTable(
  'gov_record_artifacts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    provisionId: uuid('provision_id').references(() => provisions.id, { onDelete: 'cascade' }),
    initiativeId: uuid('initiative_id').references(() => initiatives.id, { onDelete: 'cascade' }),
    artifactId: uuid('artifact_id')
      .notNull()
      .unique('gov_record_artifacts_artifact_unique')
      .references(() => artifacts.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_gov_record_artifacts_provision_id').on(table.provisionId),
    index('idx_gov_record_artifacts_initiative_id').on(table.initiativeId),
    check('gov_record_artifacts_one_record', sql`num_nonnulls(${table.provisionId}, ${table.initiativeId}) = 1`),
  ]
)

// ============================================================================
// FIGURES
// ============================================================================
// Domain definition: "Figure" in GLOSSARY.md. One row per record, label,
// standing and day: a newer Figure of a label is another row, and the older
// stays. Written only by applying `figure` Edits
// (tooling/scripts/research/figures.mjs). A record's key figures, the latest
// observed one per label, are picked by keyFigures (lib/domain/figures.ts).
export const figures = pgTable(
  'gov_figures',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // The record: a Provision or an Initiative, exactly one.
    provisionId: uuid('provision_id').references(() => provisions.id, { onDelete: 'cascade' }),
    initiativeId: uuid('initiative_id').references(() => initiatives.id, { onDelete: 'cascade' }),
    // What is counted, in the Entity's language, at most a few words
    // ("Biglietto ordinario", "Stazioni"). The same label pairs what was
    // promised with what is, and one day's number with the next.
    label: text('label').notNull(),
    value: numeric('value', { mode: 'number' }).notNull(),
    // As shown after the number ("€", "km", "stazioni"). One per label.
    unit: text('unit').notNull(),
    // intended: what was promised; observed: what is.
    standing: text('standing', { enum: FIGURE_STANDINGS }).notNull(),
    // The day it refers to: as of, for an observed one (always there); due,
    // for an intended one, null when none is stated.
    day: date('day'),
    // The place of its label among the record's, 0 first; the same on every
    // Figure of the label.
    position: integer('position').notNull(),
    // The Document it was read in.
    documentId: uuid('document_id').references(() => documents.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique('gov_figures_unique')
      .on(table.provisionId, table.initiativeId, table.label, table.standing, table.day)
      .nullsNotDistinct(),
    index('idx_gov_figures_initiative_id').on(table.initiativeId),
    index('idx_gov_figures_document_id').on(table.documentId),
    check('gov_figures_one_record', sql`num_nonnulls(${table.provisionId}, ${table.initiativeId}) = 1`),
    check('gov_figures_standing_check', sql`${table.standing} IN ('intended', 'observed')`),
    check('gov_figures_observed_on_a_day', sql`${table.standing} = 'intended' OR ${table.day} IS NOT NULL`),
  ]
)

// ============================================================================
// HISTORY SUBSYSTEM (gov_changes)
// ============================================================================
// Domain definition: "Change" in GLOSSARY.md. One dated point on one record.
//
// target_type + target_id is a polymorphic reference with no foreign key.
// A record's lifecycle dates (first named, started, target, ended; a
// Provision's start and end) are its own columns and are never repeated here:
// lib/domain/timeline.ts puts the two together.
//
// Applying an Edit that replaces a filled status, target_on, planned_cost or
// a Provision's ends_on writes one row here by itself
// (tooling/scripts/research/edits.mjs). The others are written by a `change`
// Edit (changes.mjs, beside it).
export const changes = pgTable(
  'gov_changes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // The Event that records it. No pipeline writes it, only the seed: a Change
    // cites its Documents directly (gov_change_documents).
    eventId: uuid('event_id').references(() => events.id, { onDelete: 'cascade' }),
    targetType: text('target_type', {
      enum: ['provision', 'initiative', 'entity', 'administration'],
    }).notNull(),
    targetId: uuid('target_id').notNull(),
    // The initiative that produced this change, when there is one (e.g. the metro
    // extension behind "three new stations open"). Distinct from the target: a
    // change that targets an initiative is a step in the effort itself.
    initiativeId: uuid('initiative_id').references(() => initiatives.id, { onDelete: 'set null' }),
    // step: a step of an effort (an approval, funding granted, a tender
    // awarded); postponed: its deadline moved; cost: its committed cost moved;
    // status: its status moved, or the day a Provision ends; parameter: a term
    // of a Provision (a fare, the hours, the area covered); other: the rest.
    kind: text('kind', { enum: CHANGE_KINDS }).notNull(),
    // What moved, when a value did: the column it is on the record (target_on,
    // planned_cost, status, ends_on) or, for a parameter, its name; with the
    // value before and after, as text (a day as YYYY-MM-DD, a cost in whole
    // units of the record's currency).
    field: text('field'),
    oldValue: text('old_value'),
    newValue: text('new_value'),
    // actual: it happened; planned: announced for that day.
    type: text('type', {
      enum: ['actual', 'planned'],
    })
      .notNull()
      .default('actual'),
    // The day it takes or took effect; with `seen`, the day Pint saw it, as no
    // Document says when it happened.
    date: date('date').notNull(),
    seen: boolean('seen').notNull().default(false),
    // One line in the entity's language. Null only on a row written by applying
    // an Edit, which the pages word from field and values.
    description: text('description'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('gov_changes_kind_check', sql`${table.kind} IN ('step', 'postponed', 'cost', 'status', 'parameter', 'other')`),
    check('gov_changes_values_check', sql`${table.field} IS NOT NULL OR (${table.oldValue} IS NULL AND ${table.newValue} IS NULL)`),
    check('gov_changes_says_what', sql`${table.description} IS NOT NULL OR ${table.field} IS NOT NULL`),
  ]
)

// The Documents that show a Change.
export const changeDocuments = pgTable(
  'gov_change_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    changeId: uuid('change_id')
      .notNull()
      .references(() => changes.id, { onDelete: 'cascade' }),
    documentId: uuid('document_id')
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('gov_change_documents_unique').on(table.changeId, table.documentId),
    index('idx_gov_change_documents_document_id').on(table.documentId),
  ]
)
