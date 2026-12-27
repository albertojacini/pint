import { notFound } from 'next/navigation'
import { getTranslations, getFormatter, getLocale } from 'next-intl/server'
import { db } from '@/lib/db/client'
import { entities } from '@/lib/db/schema'
import { SectionL1 } from '@/components/custom-ui/section'
import { Lead, PageTitle } from '@/components/custom-ui/typography'
import { OtherNames } from '@/components/custom-ui/other-names'
import { CheckDay } from '@/components/custom-ui/check-day'
import { isOver } from '@/lib/domain/government'
import { Breadcrumbs } from '@/components/custom-ui/breadcrumbs'
import { MarkdownContent } from '@/components/custom-ui/markdown-content'
import { RecordTimeline } from '@/components/custom-ui/record-timeline'
import { KeyFigures } from '@/components/custom-ui/key-figures'
import { ArtifactView } from '@/components/custom-ui/artifact-view'
import { RecordSources } from '@/components/sources/record-sources'
import { InitiativeExtents, InitiativeFacts, InitiativeTargets } from '@/components/initiatives/initiative-details'
import { verdictMarks } from '@/components/initiatives/marks'
import { slipFacts } from '@/components/initiatives/slip'
import { getInitiativeByIdPrefix } from '@/lib/actions/initiatives'
import { getRecordTimeline } from '@/lib/actions/timeline'
import { getArtifacts } from '@/lib/actions/artifacts'
import { getRecordSources } from '@/lib/actions/sources'
import { keyFigures } from '@/lib/domain/figures'
import { getExtents } from '@/lib/domain/initiative-delivery'
import { getStorageUrl } from '@/lib/storage'
import { parseUrlSlug, entityPath, idStartsWith, provisionPath } from '@/lib/utils'

interface PageProps {
  params: Promise<{
    slug: string
    initiativeSlug: string
  }>
}

export default async function InitiativeDetailPage({ params }: PageProps) {
  const te = await getTranslations('entities')
  const ti = await getTranslations('initiatives')
  const ts = await getTranslations('recordSources')
  const tt = await getTranslations('timeline')
  const tf = await getTranslations('figures')
  const ta = await getTranslations('artifacts')
  const format = await getFormatter()
  const locale = await getLocale()
  const { slug: entityUrlSlug, initiativeSlug } = await params
  const { idPrefix: entityIdPrefix } = parseUrlSlug(entityUrlSlug)
  const { idPrefix: initiativeIdPrefix } = parseUrlSlug(initiativeSlug)

  const [entity] = await db.select().from(entities).where(idStartsWith(entities.id, entityIdPrefix))
  if (!entity) notFound()

  // Under another Entity's address, an Initiative is not found.
  const initiative = await getInitiativeByIdPrefix(initiativeIdPrefix, entity.id)
  if (!initiative) notFound()

  const sources = await getRecordSources({ initiativeId: initiative.id })
  const timeline = await getRecordTimeline({ initiativeId: initiative.id })
  const artifacts = await getArtifacts({ initiativeId: initiative.id })
  const figures = keyFigures(initiative.figures)
  const extents = getExtents(initiative.figures)
  const mediaUrl = getStorageUrl('avatars', initiative.avatarUrl)
  const formatDate = (date: string) => format.dateTime(new Date(date), { dateStyle: 'medium', timeZone: 'UTC' })

  // Status first, and only when known: nothing stands in for a missing one.
  const facts = [
    initiative.status && ti(initiative.status),
    initiative.launchedBy && ti('launchedBy', { administration: initiative.launchedBy.name }),
    initiative.startedOn && ti('startedOn', { date: formatDate(initiative.startedOn) }),
    initiative.endedOn
      ? ti('endedOn', { date: formatDate(initiative.endedOn) })
      : initiative.targetOn && ti('dueOn', { date: formatDate(initiative.targetOn) }),
    ...slipFacts(ti, initiative.verdict, initiative.targetOn, formatDate),
  ].filter((fact): fact is string => Boolean(fact))
  const marks = verdictMarks(ti, initiative.verdict)

  return (
    <div>
      <Breadcrumbs
        items={[
          { label: te('breadcrumb'), href: '/entities' },
          { label: entity.name, href: entityPath(entity) },
          { label: ti('title'), href: `${entityPath(entity)}/initiatives` },
          { label: initiative.title },
        ]}
      />

      <div className="mb-6">
        <div className="flex items-center gap-4 mb-3">
          {mediaUrl && (
            <img
              src={mediaUrl}
              alt={initiative.title}
              className="w-16 h-16 flex-shrink-0 rounded-lg object-cover"
            />
          )}
          <div className="flex-1">
            <PageTitle>{initiative.title}</PageTitle>
            <OtherNames names={initiative.otherNames} />
            {initiative.tagline && <Lead>{initiative.tagline}</Lead>}
            <InitiativeFacts facts={facts} marks={marks} className="mt-1" />
            <CheckDay
              day={initiative.checkedOn}
              over={isOver({ kind: 'initiative', ...initiative }, new Date().toISOString().slice(0, 10))}
            />
          </div>
        </div>
      </div>

      {figures.length > 0 && (
        <SectionL1 title={tf('title')}>
          <KeyFigures figures={figures} />
        </SectionL1>
      )}

      {extents.length > 0 && (
        <SectionL1 title={ti('extent')}>
          <InitiativeExtents extents={extents} />
        </SectionL1>
      )}

      {initiative.description && (
        <SectionL1 title={ti('description')}>
          <MarkdownContent content={initiative.description} />
        </SectionL1>
      )}

      {initiative.provisions.length > 0 && (
        <SectionL1 title={ti('targets')}>
          <InitiativeTargets
            targets={initiative.provisions.map((provision) => ({
              id: provision.id,
              title: provision.title,
              href: provisionPath(provision.entity, provision),
              effect: ti(provision.effect),
            }))}
          />
        </SectionL1>
      )}

      {timeline.length > 0 && (
        <SectionL1 title={tt('title')}>
          <RecordTimeline points={timeline} currency={initiative.currency} />
        </SectionL1>
      )}

      {artifacts.length > 0 && (
        <SectionL1 title={ta('title')}>
          <div className="space-y-8">
            {artifacts.map((artifact) => (
              <ArtifactView
                key={artifact.id}
                artifact={artifact}
                locale={locale}
                labels={{ asOf: ta('asOf'), sources: ta('sources'), note: ta('note'), untitled: ts('untitled') }}
              />
            ))}
          </div>
        </SectionL1>
      )}

      <SectionL1 title={ts('title')}>
        <RecordSources
          sources={sources}
          locale={locale}
          labels={{ empty: ts('empty'), untitled: ts('untitled'), fetchedOn: ts('fetchedOn') }}
        />
      </SectionL1>
    </div>
  )
}
