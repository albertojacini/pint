import { notFound } from 'next/navigation'
import { Link } from '@/i18n/navigation'
import { getTranslations, getFormatter, getLocale } from 'next-intl/server'
import { db } from '@/lib/db/client'
import { entities } from '@/lib/db/schema'
import { SectionL1 } from '@/components/custom-ui/section'
import { PageTitle } from '@/components/custom-ui/typography'
import { Breadcrumbs } from '@/components/custom-ui/breadcrumbs'
import { MarkdownContent } from '@/components/custom-ui/markdown-content'
import { RecordSources } from '@/components/sources/record-sources'
import { getInitiativeByIdPrefix } from '@/lib/actions/initiatives'
import { getRecordSources } from '@/lib/actions/sources'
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
  const format = await getFormatter()
  const locale = await getLocale()
  const { slug: entityUrlSlug, initiativeSlug } = await params
  const { idPrefix: entityIdPrefix } = parseUrlSlug(entityUrlSlug)
  const { idPrefix: initiativeIdPrefix } = parseUrlSlug(initiativeSlug)

  const [entity] = await db.select().from(entities).where(idStartsWith(entities.id, entityIdPrefix))
  if (!entity) notFound()

  const initiative = await getInitiativeByIdPrefix(initiativeIdPrefix)
  if (!initiative) notFound()

  const sources = await getRecordSources({ initiativeId: initiative.id })
  const mediaUrl = getStorageUrl('avatars', initiative.avatarUrl)
  const formatDate = (date: string) => format.dateTime(new Date(date), { dateStyle: 'medium' })

  // Status first, and only when known: nothing stands in for a missing one.
  const facts = [
    initiative.status && ti(initiative.status),
    initiative.launchedBy && ti('launchedBy', { administration: initiative.launchedBy.name }),
    initiative.startedOn && ti('startedOn', { date: formatDate(initiative.startedOn) }),
    initiative.endedOn
      ? ti('endedOn', { date: formatDate(initiative.endedOn) })
      : initiative.targetOn && ti('promisedFor', { date: formatDate(initiative.targetOn) }),
  ].filter(Boolean)
  const marks = [
    initiative.verdict.timing === 'late' && ti('late'),
    initiative.verdict.budget === 'over' && ti('overBudget'),
  ].filter(Boolean)

  return (
    <div>
      <Breadcrumbs
        items={[
          { label: te('breadcrumb'), href: '/entities' },
          { label: entity.name, href: entityPath(entity) },
          { label: ti('title') },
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
            {initiative.tagline && <p className="text-muted-foreground">{initiative.tagline}</p>}
            {(facts.length > 0 || marks.length > 0) && (
              <p className="text-sm text-muted-foreground mt-1">
                {facts.join(' · ')}
                {facts.length > 0 && marks.length > 0 && ' · '}
                {marks.length > 0 && <span className="text-amber-600">{marks.join(', ')}</span>}
              </p>
            )}
          </div>
        </div>
      </div>

      {initiative.description && (
        <SectionL1 title={ti('description')}>
          <MarkdownContent content={initiative.description} />
        </SectionL1>
      )}

      {initiative.provisions.length > 0 && (
        <SectionL1 title={ti('targets')}>
          <ul className="divide-y divide-border/50">
            {initiative.provisions.map((provision) => (
              <li key={provision.id} className="py-2 flex items-baseline gap-2">
                <Link
                  href={provisionPath(provision.entity, provision)}
                  className="text-sm text-primary hover:underline"
                >
                  {provision.title}
                </Link>
                <span className="text-xs text-muted-foreground">{ti(provision.effect)}</span>
              </li>
            ))}
          </ul>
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
