export const idea = 'What ships today: a ruled overview in Noto Sans, a console panel for its provisions, then cards, pills and dashed boxes on the other pages.'

// The markup of the three pages in `app/[locale]/entities/[slug]/`, with the
// shipped components, their queries replaced by the data.
import { useMemo } from 'react'
import { Globe, Menu, Moon, Search } from 'lucide-react'
import { useFormatter, useLocale, useTranslations } from 'next-intl'
import { CouncilDots } from '@/components/administrations/council-dots'
import { ElectionsSection } from '@/components/administrations/election-cards'
import { ExecutiveMembers } from '@/components/administrations/executive-members'
import { Box } from '@/components/custom-ui/box'
import { Breadcrumbs } from '@/components/custom-ui/breadcrumbs'
import { EntityClassificationBadge } from '@/components/custom-ui/classification-badge'
import { MarkdownContent } from '@/components/custom-ui/markdown-content'
import { PageNavBar } from '@/components/custom-ui/page-nav'
import { RelevanceDots } from '@/components/custom-ui/relevance-dots'
import { RuledSection, RuledSubsection } from '@/components/custom-ui/ruled-section'
import { PageHeader, SectionL1 } from '@/components/custom-ui/section'
import { SectionInsight } from '@/components/custom-ui/section-insight'
import { Tags } from '@/components/custom-ui/tags'
import { PageTitle } from '@/components/custom-ui/typography'
import { EntityActions } from '@/components/entities/entity-actions'
import { EssentialStats } from '@/components/entities/essential-stats'
import { FinancialTrends } from '@/components/entities/financial-overview'
import { EventHeatmap } from '@/components/events/event-heatmap'
import { EventList } from '@/components/events/event-list'
import { InitiativeRow } from '@/components/initiatives/initiative-cards'
import { Footer } from '@/components/navigation/footer'
import { ProvisionCard } from '@/components/provisions/provision-cards'
import { ProvisionIcon } from '@/components/provisions/provision-icon'
import { ProvisionsFilterBar } from '@/components/provisions/provisions-filter-bar'
import { ProvisionsSection } from '@/components/provisions/provisions-section'
import { RecordSources } from '@/components/sources/record-sources'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/cn'
import { datasets, provisionLists, provisionPages, relevantEvents, type SectionId } from './data'
import { useView } from './frame'

/** The navbar's look; the real one needs Supabase. */
function Navbar() {
  return (
    <div className="sticky top-0 z-50 border-b border-gray-200 bg-white dark:border-border dark:bg-background">
      <div className="container flex h-14 items-center justify-between text-gray-600 dark:text-foreground/80">
        <span className="flex items-center gap-2 text-xl font-bold text-foreground">
          <span className="h-8 w-8 rounded-full bg-gray-300" />
          Pint
        </span>
        <span className="flex items-center gap-5">
          <Globe className="h-4 w-4" />
          <Moon className="h-5 w-5" />
          <Search className="h-5 w-5" />
          <Menu className="h-6 w-6" />
        </span>
      </div>
    </div>
  )
}

function Overview() {
  const t = useTranslations('entities')
  const entity = datasets[useView().data]
  const { politics, financials, events } = entity
  const heatmap = useMemo(() => events.map((e) => ({ date: new Date(e.date), value: 1 })), [events])
  const text = (id: SectionId) => entity.sections.find((s) => s.id === id)!.insight
  const insight = (id: SectionId) => text(id) && <SectionInsight content={text(id)!} />
  const viewAll = (href: string) => (
    <Link href={href} className="shrink-0 text-sm text-link hover:underline">
      {t('viewAll')}
    </Link>
  )
  const base = `/entities/${entity.slug}`
  const sections = [
    { id: 'overview', label: t('overview') },
    ...(politics ? [{ id: 'politics', label: t('politics') }] : []),
    { id: 'administration', label: t('administration') },
    ...(financials ? [{ id: 'financials', label: t('financials') }] : []),
    { id: 'events', label: t('events') },
    ...(text('performance') ? [{ id: 'performance', label: t('performanceIndicators') }] : []),
    ...(text('community') ? [{ id: 'community', label: t('pintCommunity') }] : []),
  ]

  return (
    <div>
      <Breadcrumbs items={[{ label: t('breadcrumb'), href: '/entities' }, { label: entity.name }]} />
      <header id="overview" className="mb-3 scroll-mt-24">
        <div className="mb-6 flex items-center gap-3">
          <EntityClassificationBadge type={entity.type} />
          <Tags tags={entity.tags} />
          <div className="ml-auto">
            <EntityActions entity={entity} />
          </div>
        </div>
        <div className="mb-4 flex items-center gap-2">
          {entity.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={entity.avatar} alt={entity.name} className="h-8 w-8 rounded-full object-cover" />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 dark:bg-muted">
              <span className="text-xl font-bold text-gray-400 dark:text-muted-foreground">{entity.name.charAt(0)}</span>
            </div>
          )}
          <PageTitle>{entity.name}</PageTitle>
        </div>
        <Box variant="muted" padding="md" className="space-y-2">
          <EssentialStats population={entity.population} stats={entity.stats} />
          <div className="text-xs text-muted-foreground">
            <span className="mr-1.5 text-muted-foreground/60">{t('relatedEntities')}</span>
            {entity.related.map((name, i) => (
              <span key={name}>
                <Link href="/entities" className="text-link hover:underline">{name}</Link>
                {i < entity.related.length - 1 && <span className="text-foreground/20"> · </span>}
              </span>
            ))}
          </div>
        </Box>
      </header>

      <PageNavBar sections={sections} className="mb-3" />

      {politics && (
        <RuledSection id="politics" title={t('politics')} action={viewAll(`${base}/ad`)} intro={insight('politics')}>
          <RuledSubsection title="Consiglio comunale">
            <CouncilDots composition={politics.council} />
          </RuledSubsection>
          <RuledSubsection title="Giunta comunale">
            <ExecutiveMembers members={politics.members} variant="grid-minimal" />
          </RuledSubsection>
          <RuledSubsection title="Elezioni">
            <ElectionsSection nextElection={{ date: politics.nextElection }} history={politics.elections} />
          </RuledSubsection>
        </RuledSection>
      )}
      <RuledSection
        id="administration"
        title={t('administration')}
        action={viewAll(`${base}/provisions`)}
        intro={
          <div className="space-y-4">
            {insight('administration')}
            <ProvisionsSection {...entity.provisions} />
          </div>
        }
      />
      {financials && (
        <RuledSection
          id="financials"
          title={t('financials')}
          intro={
            <div className="space-y-4">
              {insight('financials')}
              <FinancialTrends data={financials} />
            </div>
          }
        />
      )}
      <RuledSection
        id="events"
        title={t('events')}
        action={viewAll(`${base}/events`)}
        intro={
          <div className="space-y-4">
            {insight('events')}
            <EventHeatmap data={heatmap} />
          </div>
        }
      >
        <RuledSubsection title={t('mostRelevant')}>
          <EventList events={relevantEvents(events)} />
        </RuledSubsection>
        <RuledSubsection title={t('latest')}>
          <EventList events={events.slice(0, 10)} />
        </RuledSubsection>
      </RuledSection>
      {text('performance') && <RuledSection id="performance" title={t('performanceIndicators')} intro={insight('performance')} />}
      {text('community') && <RuledSection id="community" title={t('pintCommunity')} intro={insight('community')} />}
    </div>
  )
}

function Provisions() {
  const t = useTranslations('provisions')
  const te = useTranslations('entities')
  const { data } = useView()
  const entity = datasets[data]
  const provisions = provisionLists[data]
  return (
    <div>
      <Breadcrumbs
        items={[
          { label: te('breadcrumb'), href: '/entities' },
          { label: entity.name, href: `/entities/${entity.slug}` },
          { label: t('breadcrumb') },
        ]}
      />
      <PageHeader title={t('title')} description={t('provisionCount', { name: entity.name, count: provisions.length })} />
      <div className="mb-8">
        <ProvisionsFilterBar />
      </div>
      {provisions.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {provisions.map((p) => (
            <ProvisionCard
              key={p.slug}
              provision={{
                ...p,
                id: p.slug,
                rootCategory: p.root && p.root.key,
                types: [],
                relevance: null,
                ideaId: null,
                ideaTitle: null,
                highlights: null,
                changelog: null,
                tags: [],
              }}
              entity={{ id: entity.id, slug: entity.slug }}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-gray-200 bg-white p-8">
          <p className="text-center text-gray-500">{t('noProvisionsFound')}</p>
        </div>
      )}
    </div>
  )
}

function Provision() {
  const t = useTranslations('provisions')
  const te = useTranslations('entities')
  const td = useTranslations('discussions')
  const ti = useTranslations('initiatives')
  const ts = useTranslations('recordSources')
  const format = useFormatter()
  const locale = useLocale()
  const provision = provisionPages[useView().data]
  const { table } = provision

  return (
    <div>
      <Breadcrumbs
        items={[
          { label: te('breadcrumb'), href: '/entities' },
          { label: 'Comune di Milano', href: '/entities/comune-di-milano' },
          { label: t('breadcrumb'), href: '/entities/comune-di-milano/provisions' },
          { label: provision.title },
        ]}
      />
      <div className="mb-6">
        <div className="mb-3 flex items-center gap-4">
          {provision.icon && <ProvisionIcon icon={provision.icon} root={provision.root && provision.root.key} size={64} />}
          <div className="flex-1">
            <div className="mb-1 flex items-start gap-3">
              <PageTitle>{provision.title}</PageTitle>
              <div className="ml-auto">
                <RelevanceDots score={null} size="md" />
              </div>
            </div>
            <p className="text-muted-foreground">{provision.tagline || 'No description available'}</p>
          </div>
        </div>
      </div>

      {provision.initiatives.length > 0 && (
        <SectionL1 title={ti('title')}>
          <div className="divide-y divide-border/50">
            {provision.initiatives.map((i) => {
              const date = i.endedOn ?? i.targetOn
              return (
                <Link key={i.slug} href="/entities/comune-di-milano/initiatives" className="block transition-colors hover:bg-muted/30">
                  <InitiativeRow
                    labels={{ late: ti('late'), overBudget: ti('overBudget') }}
                    initiative={{
                      title: i.title,
                      tagline: i.tagline,
                      status: i.status,
                      statusLabel: i.status && ti(i.status),
                      effectLabel: ti(i.effect),
                      entityName: 'Comune di Milano',
                      targetLabel: date && ti(i.endedOn ? 'endedOn' : 'promisedFor', { date: format.dateTime(new Date(date), { dateStyle: 'medium' }) }),
                    }}
                  />
                </Link>
              )
            })}
          </div>
        </SectionL1>
      )}

      {provision.highlights.length > 0 && (
        <SectionL1 title={t('keyData')}>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {provision.highlights.map((item) => (
              <div key={item.label}>
                <div className="text-xs text-muted-foreground">{item.label}</div>
                <div className="text-lg font-semibold">{item.value}</div>
              </div>
            ))}
          </div>
        </SectionL1>
      )}

      {provision.description && (
        <SectionL1 title={t('description')}>
          <MarkdownContent content={provision.description} />
        </SectionL1>
      )}

      {table && (
        <SectionL1 title={t('dataAndArtifacts')}>
          <div className="rounded-md border border-border/30 bg-background/50 p-4">
            <div className="mb-3 flex items-center gap-2">
              <h3 className="flex-1 text-sm font-medium">{table.title}</h3>
              <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">Table</span>
              <span className="rounded bg-green-50 px-1.5 py-0.5 text-xs text-green-600">● Complete</span>
            </div>
            <p className="mb-3 text-sm text-muted-foreground">{table.description}</p>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr>
                    {table.headers.map((h) => (
                      <th key={h} className="border-b border-border/50 bg-muted px-3 py-2 text-left font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row) => (
                    <tr key={row[0]} className="transition-colors hover:bg-muted/30">
                      {row.map((cell) => (
                        <td key={cell} className="border-b border-border/30 px-3 py-1.5">{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 space-y-2 border-t border-border/30 pt-3">
              <div className="text-xs text-muted-foreground">
                <span className="font-medium">Data notes: </span>
                {table.notes}
              </div>
            </div>
          </div>
        </SectionL1>
      )}

      <SectionL1 title={ts('title')}>
        <RecordSources
          sources={provision.sources}
          locale={locale}
          labels={{ empty: ts('empty'), untitled: ts('untitled'), fetchedOn: ts('fetchedOn') }}
        />
      </SectionL1>

      <SectionL1 title={t('performanceComparison')}>
      <div className="space-y-6">
        {/* Goals & Achievements */}
        <div className="border border-dashed border-border rounded-lg p-4 bg-muted/20">
          <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
            <span>🎯</span> {t('goalsAchievements')}
          </h4>
          <p className="text-xs text-muted-foreground mb-3">{t('goalsDescription')}</p>
          <div className="grid grid-cols-3 gap-3 opacity-50">
            <div className="bg-background rounded p-2 text-center">
              <div className="text-xs text-muted-foreground">{t('target')}</div>
              <div className="text-sm font-medium">--</div>
            </div>
            <div className="bg-background rounded p-2 text-center">
              <div className="text-xs text-muted-foreground">{t('actual')}</div>
              <div className="text-sm font-medium">--</div>
            </div>
            <div className="bg-background rounded p-2 text-center">
              <div className="text-xs text-muted-foreground">{t('progress')}</div>
              <div className="text-sm font-medium">--%</div>
            </div>
          </div>
        </div>

        {/* Theory vs Implementation Analysis */}
        <div className="border border-dashed border-border rounded-lg p-4 bg-muted/20">
          <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
            <span>⚖️</span> {t('theoryVsImplementation')}
          </h4>
          <p className="text-xs text-muted-foreground mb-3">{t('theoryDescription')}</p>
          <div className="overflow-x-auto opacity-50">
            <table className="text-xs w-full border-collapse">
              <thead>
                <tr className="border-b border-border/50">
                  <th className="text-left py-2 px-2 font-medium">{t('aspect')}</th>
                  <th className="text-left py-2 px-2 font-medium">{t('theoryGeneral')}</th>
                  <th className="text-left py-2 px-2 font-medium">{t('thisImplementation')}</th>
                  <th className="text-center py-2 px-2 font-medium w-16">{t('rating')}</th>
                </tr>
              </thead>
              <tbody className="text-muted-foreground">
                <tr className="border-b border-border/30">
                  <td className="py-2 px-2">Coverage</td>
                  <td className="py-2 px-2">City-wide zones</td>
                  <td className="py-2 px-2">Central area only</td>
                  <td className="py-2 px-2 text-center">
                    <span className="inline-block w-4 h-4 rounded bg-yellow-200"></span>
                  </td>
                </tr>
                <tr className="border-b border-border/30">
                  <td className="py-2 px-2">Pricing</td>
                  <td className="py-2 px-2">Dynamic pricing</td>
                  <td className="py-2 px-2">Fixed tariff</td>
                  <td className="py-2 px-2 text-center">
                    <span className="inline-block w-4 h-4 rounded bg-red-200"></span>
                  </td>
                </tr>
                <tr className="border-b border-border/30">
                  <td className="py-2 px-2">Exemptions</td>
                  <td className="py-2 px-2">Minimal</td>
                  <td className="py-2 px-2">Well-targeted</td>
                  <td className="py-2 px-2 text-center">
                    <span className="inline-block w-4 h-4 rounded bg-green-200"></span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Stakeholder Impact */}
        <div className="border border-dashed border-border rounded-lg p-4 bg-muted/20">
          <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
            <span>👥</span> {t('stakeholderImpact')}
          </h4>
          <p className="text-xs text-muted-foreground mb-3">{t('stakeholderDescription')}</p>
          <div className="flex gap-4 opacity-50">
            <div className="flex-1 bg-green-50 rounded p-2 text-center">
              <div className="text-xs text-green-700">{t('benefits')}</div>
              <div className="text-sm text-green-800">-- {t('groups')}</div>
            </div>
            <div className="flex-1 bg-red-50 rounded p-2 text-center">
              <div className="text-xs text-red-700">{t('affected')}</div>
              <div className="text-sm text-red-800">-- {t('groups')}</div>
            </div>
          </div>
        </div>

        {/* Financial Impact */}
        <div className="border border-dashed border-border rounded-lg p-4 bg-muted/20">
          <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
            <span>💰</span> {t('financialImpact')}
          </h4>
          <p className="text-xs text-muted-foreground mb-3">{t('financialDescription')}</p>
          <div className="grid grid-cols-2 gap-3 opacity-50">
            <div className="bg-background rounded p-2">
              <div className="text-xs text-muted-foreground">{t('annualBudget')}</div>
              <div className="text-sm font-medium">€--</div>
            </div>
            <div className="bg-background rounded p-2">
              <div className="text-xs text-muted-foreground">{t('revenueGenerated')}</div>
              <div className="text-sm font-medium">€--</div>
            </div>
          </div>
        </div>

        {/* Comparative Benchmarking */}
        <div className="border border-dashed border-border rounded-lg p-4 bg-muted/20">
          <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
            <span>🌍</span> {t('comparativeBenchmarking')}
          </h4>
          <p className="text-xs text-muted-foreground mb-3">{t('benchmarkDescription')}</p>
          <div className="flex flex-wrap gap-2 opacity-50">
            <span className="text-xs bg-background px-2 py-1 rounded">London</span>
            <span className="text-xs bg-background px-2 py-1 rounded">Stockholm</span>
            <span className="text-xs bg-background px-2 py-1 rounded">Singapore</span>
            <span className="text-xs text-muted-foreground px-2 py-1">{t('more')}</span>
          </div>
        </div>
      </div>
    </SectionL1>

      <SectionL1
        title={td('title')}
        action={<Link href="/discussions" className="text-sm text-primary hover:underline">{td('viewAll')}</Link>}
      >
        <div className="rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center">
          <p className="mb-3 text-sm text-muted-foreground">{td('noDiscussions')}</p>
          <Link href="/discussions/new" className="text-sm text-primary hover:underline">{td('startDiscussion')}</Link>
        </div>
      </SectionL1>
    </div>
  )
}

export function Current() {
  const { page, theme } = useView()
  // Only the overview ships with a dark theme (lib/theme.ts).
  const dark = theme === 'Dark' && page === 'Overview'
  return (
    <div className={cn(dark && 'dark')}>
      <div className="bg-background text-foreground" style={{ fontFamily: '"Noto Sans", sans-serif' }}>
        <Navbar />
        <main className="container pb-16 pt-8 md:pb-8">
          {page === 'Overview' ? <Overview /> : page === 'Provisions' ? <Provisions /> : <Provision />}
        </main>
        <Footer />
      </div>
    </div>
  )
}
