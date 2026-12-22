export const idea = 'What ships today: one column of titled sections, a dashed box for every insight, the section list on the right.'

import { Box } from '@/components/custom-ui/box'
import { Breadcrumbs } from '@/components/custom-ui/breadcrumbs'
import { EntityClassificationBadge } from '@/components/custom-ui/classification-badge'
import { PageNavLayout } from '@/components/custom-ui/page-nav'
import { SectionInsight } from '@/components/custom-ui/section-insight'
import { SectionL1, SectionL2 } from '@/components/custom-ui/section'
import { Tags } from '@/components/custom-ui/tags'
import { PageTitle } from '@/components/custom-ui/typography'
import { CouncilDots } from '@/components/administrations/council-dots'
import { ElectionsSection } from '@/components/administrations/election-cards'
import { ExecutiveMembers } from '@/components/administrations/executive-members'
import { EntityActions } from '@/components/entities/entity-actions'
import { EssentialStats } from '@/components/entities/essential-stats'
import { FinancialTrends } from '@/components/entities/financial-overview'
import { EventHeatmap } from '@/components/events/event-heatmap'
import { EventList } from '@/components/events/event-list'
import { ProvisionsSection } from '@/components/provisions/provisions-section'
import { useMemo } from 'react'
import { relevantEvents, type SectionId } from './data'
import { usePage } from './frame'
import { Avatar, heatmapData } from './shared'

const VIEW_ALL = <span className="text-sm text-link hover:underline">Vedi tutti</span>
const SOON = <p className="text-sm text-muted-foreground">Prossimamente</p>

/** The markup of `app/[locale]/entities/[slug]/page.tsx`, its queries replaced by the data. */
export function CurrentLayout() {
  const page = usePage()
  const { politics, financials, events } = page
  const heatmap = useMemo(() => heatmapData(events), [events])
  const insight = (id: SectionId) => {
    const content = page.sections.find((s) => s.id === id)!.insight
    return content && <SectionInsight content={content} className="mb-4" />
  }
  const nav = page.sections.filter((s) => (s.id !== 'politics' || politics) && (s.id !== 'financials' || financials))

  return (
    <div className="container pb-16 pt-8">
      <Breadcrumbs items={[{ label: 'Enti', href: '/entities' }, { label: page.name }]} />
      <PageNavLayout sections={[{ id: 'overview', label: 'Panoramica' }, ...nav.map((s) => ({ id: s.id, label: s.title }))]}>
        <section id="overview" className="mb-10 scroll-mt-32 lg:scroll-mt-20">
          <div className="mb-6 flex items-center gap-3">
            <EntityClassificationBadge type={page.type} />
            <Tags tags={page.tags} />
            <div className="ml-auto">
              <EntityActions entity={page} />
            </div>
          </div>
          <div className="mb-4 flex items-center gap-2">
            <Avatar page={page} className="h-8 w-8" />
            <PageTitle>{page.name}</PageTitle>
          </div>
          <Box variant="muted" padding="md" className="space-y-2">
            <EssentialStats population={page.population} stats={page.stats} />
            <div className="text-xs text-muted-foreground">
              <span className="mr-1.5 text-muted-foreground/60">Enti correlati:</span>
              {page.related.map((name, i) => (
                <span key={name}>
                  <span className="text-link">{name}</span>
                  {i < page.related.length - 1 && <span className="text-foreground/20"> · </span>}
                </span>
              ))}
            </div>
          </Box>
        </section>

        {politics && (
          <SectionL1 id="politics" title="Politica" action={VIEW_ALL}>
            {insight('politics')}
            <div className="space-y-6">
              <SectionL2 title="Consiglio comunale" className="mb-0">
                <CouncilDots composition={politics.council} />
              </SectionL2>
              <SectionL2 title="Giunta comunale" className="mb-0">
                <ExecutiveMembers members={politics.members} variant="grid-minimal" />
              </SectionL2>
              <ElectionsSection nextElection={{ date: politics.nextElection }} history={politics.elections} />
            </div>
          </SectionL1>
        )}

        <SectionL1 id="administration" title="Amministrazione" action={VIEW_ALL}>
          {insight('administration')}
          <SectionL2>
            <ProvisionsSection {...page.provisions} />
          </SectionL2>
          <SectionL2 title="Comunità">
            <p className="text-xs italic text-muted-foreground">Prossimamente</p>
          </SectionL2>
        </SectionL1>

        {financials && (
          <SectionL1 id="financials" title="Finanze">
            {insight('financials')}
            <FinancialTrends data={financials} />
          </SectionL1>
        )}

        <SectionL1 id="events" title="Eventi" action={VIEW_ALL}>
          {insight('events')}
          <EventHeatmap data={heatmap} />
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            <SectionL2 title="Più rilevanti">
              <EventList events={relevantEvents(events)} />
            </SectionL2>
            <SectionL2 title="Più recenti">
              <EventList events={events.slice(0, 10)} />
            </SectionL2>
          </div>
        </SectionL1>

        <SectionL1 id="performance" title="Indicatori di performance">
          {insight('performance')}
          {SOON}
        </SectionL1>
        <SectionL1 id="community" title="Comunità Pint">
          {insight('community')}
          {SOON}
        </SectionL1>
      </PageNavLayout>
    </div>
  )
}
