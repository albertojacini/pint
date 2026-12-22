import { db } from '@/lib/db/client'
import { entities, taggables, tags, administrations, members, people } from '@/lib/db/schema'
import { eq, and, desc } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { Link } from '@/i18n/navigation'
import { getGroupedEntityRelationships } from '@/lib/actions/entity-relationships'
import { EntityActions, EssentialStats, FinancialTrends } from '@/components/entities'
import { PageTitle } from '@/components/custom-ui/typography'
import { getStorageUrl } from '@/lib/storage'
import { Box } from '@/components/custom-ui/box'
import { RuledSection, RuledSubsection } from '@/components/custom-ui/ruled-section'
import { Tags } from '@/components/custom-ui/tags'
import { EntityClassificationBadge } from '@/components/custom-ui/classification-badge'
import { Breadcrumbs } from '@/components/custom-ui/breadcrumbs'
import { parseUrlSlug, idStartsWith, entityPath } from '@/lib/utils'
import { CouncilDots } from '@/components/administrations/council-dots'
import { ExecutiveMembers } from '@/components/administrations/executive-members'
import { ElectionsSection } from '@/components/administrations/election-cards'
import { getEventsByEntity, getMostRelevantEventsByEntity } from '@/lib/actions/events'
import { EventHeatmapLoader } from '@/components/events/loaders'
import { EventList } from '@/components/events/event-list'
import { ProvisionsSectionLoader } from '@/components/provisions/loaders'
import { PageNavBar, type PageNavSection } from '@/components/custom-ui/page-nav'
import { SectionInsight } from '@/components/custom-ui/section-insight'
import { getTranslations } from 'next-intl/server'

// Priority order for relationship types (higher priority = shown first)
const RELATIONSHIP_PRIORITY: Record<string, number> = {
  'parent country': 100,
  'parent region': 90,
  'parent city': 80,
  'parent district': 70,
  contains: 60,
  'member of': 50,
  'has member': 40,
  'sister city': 30,
  partner: 20,
}

interface EntityPageProps {
  params: Promise<{
    slug: string
  }>
}

export default async function EntityPage({ params }: EntityPageProps) {
  const t = await getTranslations('entities')
  const { slug: urlSlug } = await params
  const { idPrefix } = parseUrlSlug(urlSlug)

  // Fetch the entity by ID prefix
  const [entity] = await db.select().from(entities).where(idStartsWith(entities.id, idPrefix))

  if (!entity) {
    notFound()
  }

  // Fetch events, provisions, and relationships for this entity
  const [latestEvents, mostRelevantEvents] = await Promise.all([
    getEventsByEntity(entity.id, { limit: 10 }),
    getMostRelevantEventsByEntity(entity.id, 10),
  ])

  const relationships = await getGroupedEntityRelationships(entity.id)

  // Fetch tags for this entity
  const entityTags = await db
    .select({
      id: tags.id,
      name: tags.name,
      slug: tags.slug,
      category: tags.category,
    })
    .from(taggables)
    .innerJoin(tags, eq(taggables.tagId, tags.id))
    .where(and(eq(taggables.taggableType, 'entity'), eq(taggables.taggableId, entity.id)))

  // Fetch administrations for this entity
  const entityAdministrations = await db
    .select({
      id: administrations.id,
      name: administrations.name,
      termStart: administrations.termStart,
      termEnd: administrations.termEnd,
      status: administrations.status,
      description: administrations.description,
      councilComposition: administrations.councilComposition,
      electionData: administrations.electionData,
    })
    .from(administrations)
    .where(eq(administrations.entityId, entity.id))
    .orderBy(desc(administrations.termStart))

  // Get active administration
  const [activeAdmin] = entityAdministrations.filter((a) => a.status === 'active')

  // Fetch executive members for active administration
  let executiveMembers: Array<{
    name: string
    role: string
    roleTitle: string | null
    icon: string | null
    party: string | null
  }> = []

  if (activeAdmin) {
    executiveMembers = await db
      .select({
        name: people.fullName,
        role: members.roleType,
        roleTitle: members.roleTitle,
        icon: members.icon,
        party: members.party,
      })
      .from(members)
      .innerJoin(people, eq(members.personId, people.id))
      .where(and(eq(members.administrationId, activeAdmin.id), eq(members.status, 'active')))
  }

  // Build data for administration sub-components
  const councilComposition = activeAdmin?.councilComposition || undefined
  const mappedMembers = executiveMembers.map((m) => ({
    name: m.name,
    role: m.role as 'mayor' | 'councilor' | 'minister' | 'president' | 'governor' | 'member',
    roleTitle: m.roleTitle || undefined,
    icon: m.icon || undefined,
    party: m.party || undefined,
  }))
  const nextElection = activeAdmin?.electionData?.nextElection
    ? { date: activeAdmin.electionData.nextElection }
    : undefined
  const electionHistory = entityAdministrations
    .filter((admin) => admin.electionData?.electionDate)
    .map((admin) => ({
      date: admin.electionData!.electionDate!,
      turnout: admin.electionData!.turnout,
      results: admin.electionData!.results || [],
    }))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

  const hasAdministrationContent =
    (councilComposition && councilComposition.length > 0) ||
    mappedMembers.length > 0 ||
    nextElection ||
    electionHistory.length > 0

  // Build related entities
  const allRelationships = Object.entries(relationships).flatMap(([type, ents]) =>
    ents.map((e) => ({ ...e, relationshipType: type }))
  )
  const sortedRelationships = allRelationships.sort((a, b) => {
    const priorityA = RELATIONSHIP_PRIORITY[a.relationshipType] ?? 0
    const priorityB = RELATIONSHIP_PRIORITY[b.relationshipType] ?? 0
    if (priorityA !== priorityB) return priorityB - priorityA
    return a.name.localeCompare(b.name)
  })

  const insights = entity.sectionInsights

  const insight = (content?: string | null) => content && <SectionInsight content={content} />
  const viewAll = (href: string) => (
    <Link href={href} className="shrink-0 text-sm text-link hover:underline">
      {t('viewAll')}
    </Link>
  )

  // The links to the sections on the page.
  const sections: PageNavSection[] = [
    { id: 'overview', label: t('overview') },
    ...(hasAdministrationContent ? [{ id: 'politics', label: t('politics') }] : []),
    { id: 'administration', label: t('administration') },
    ...(entity.financialOverview ? [{ id: 'financials', label: t('financials') }] : []),
    { id: 'events', label: t('events') },
    ...(insights?.performanceIndicators ? [{ id: 'performance', label: t('performanceIndicators') }] : []),
    ...(insights?.community ? [{ id: 'community', label: t('pintCommunity') }] : []),
  ]

  return (
    <div>
      <Breadcrumbs
        items={[{ label: t('breadcrumb'), href: '/entities' }, { label: entity.name }]}
      />

      {/* Overview: badges, header, stats */}
      <header id="overview" className="mb-3 scroll-mt-24">
        <div className="flex items-center gap-3 mb-6">
          <EntityClassificationBadge type={entity.type as any} />
          <Tags tags={entityTags} />
          <div className="ml-auto">
            <EntityActions entity={entity} />
          </div>
        </div>

        <div className="flex items-center gap-2 mb-4">
          <div className="flex-shrink-0">
            {getStorageUrl('avatars', entity.avatarUrl) ? (
              <img
                src={getStorageUrl('avatars', entity.avatarUrl)!}
                alt={entity.name}
                className="w-8 h-8 rounded-full object-cover"
              />
            ) : (
              <div className="w-8 h-8 bg-gray-100 dark:bg-muted rounded-full flex items-center justify-center">
                <span className="text-xl font-bold text-gray-400 dark:text-muted-foreground">{entity.name.charAt(0)}</span>
              </div>
            )}
          </div>
          <PageTitle>{entity.name}</PageTitle>
        </div>

        <Box variant="muted" padding="md" className="space-y-2">
          <EssentialStats population={entity.population} stats={entity.essentialStats} />
          {sortedRelationships.length > 0 && (
            <div className="text-xs text-muted-foreground">
              <span className="text-muted-foreground/60 mr-1.5">{t('relatedEntities')}</span>
              {sortedRelationships.map((rel, index) => (
                <span key={rel.id}>
                  <Link href={entityPath(rel)} className="text-link hover:underline">
                    {rel.name}
                  </Link>
                  {index < sortedRelationships.length - 1 && (
                    <span className="text-foreground/20"> · </span>
                  )}
                </span>
              ))}
            </div>
          )}
        </Box>
      </header>

      <PageNavBar sections={sections} className="mb-3" />

      {hasAdministrationContent && (
        <RuledSection
          id="politics"
          title={t('politics')}
          action={viewAll(`/entities/${entity.slug}/ad`)}
          intro={insight(insights?.politics)}
        >
          {councilComposition && councilComposition.length > 0 && (
            <RuledSubsection title="Consiglio comunale">
              <CouncilDots composition={councilComposition} />
            </RuledSubsection>
          )}
          {mappedMembers.length > 0 && (
            <RuledSubsection title="Giunta comunale">
              <ExecutiveMembers members={mappedMembers} variant="grid-minimal" />
            </RuledSubsection>
          )}
          {(nextElection || electionHistory.length > 0) && (
            <RuledSubsection title="Elezioni">
              <ElectionsSection nextElection={nextElection} history={electionHistory} />
            </RuledSubsection>
          )}
        </RuledSection>
      )}

      <RuledSection
        id="administration"
        title={t('administration')}
        action={viewAll(`/entities/${urlSlug}/provisions`)}
        intro={
          <div className="space-y-4">
            {insight(insights?.administration)}
            <ProvisionsSectionLoader entity={entity} />
          </div>
        }
      />

      {entity.financialOverview && (
        <RuledSection
          id="financials"
          title={t('financials')}
          intro={
            <div className="space-y-4">
              {insight(insights?.financials)}
              <FinancialTrends data={entity.financialOverview} />
            </div>
          }
        />
      )}

      <RuledSection
        id="events"
        title={t('events')}
        action={viewAll(`${entityPath(entity)}/events`)}
        intro={
          <div className="space-y-4">
            {insight(insights?.events)}
            <EventHeatmapLoader entityId={entity.id} showFilters={false} />
          </div>
        }
      >
        <RuledSubsection title={t('mostRelevant')}>
          <EventList events={mostRelevantEvents} />
        </RuledSubsection>
        <RuledSubsection title={t('latest')}>
          <EventList events={latestEvents} />
        </RuledSubsection>
      </RuledSection>

      {insights?.performanceIndicators && (
        <RuledSection id="performance" title={t('performanceIndicators')} intro={insight(insights.performanceIndicators)} />
      )}
      {insights?.community && (
        <RuledSection id="community" title={t('pintCommunity')} intro={insight(insights.community)} />
      )}
    </div>
  )
}
