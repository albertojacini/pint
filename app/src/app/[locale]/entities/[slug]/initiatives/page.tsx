import { notFound } from 'next/navigation'
import { getFormatter, getTranslations } from 'next-intl/server'
import { getCategoryTitle } from '@/lib/actions/categories'
import { getFilteredInitiatives } from '@/lib/actions/initiatives'
import { db } from '@/lib/db/client'
import { entities } from '@/lib/db/schema'
import type { InitiativeStatus } from '@/lib/domain/government'
import { InitiativeRow } from '@/components/initiatives/initiative-cards'
import { keyFigures } from '@/lib/domain/figures'
import { InitiativesFilterBar } from '@/components/initiatives/initiatives-filter-bar'
import { Breadcrumbs } from '@/components/custom-ui/breadcrumbs'
import { PageHeader } from '@/components/custom-ui/section'
import { Link } from '@/i18n/navigation'
import { parseUrlSlug, entityPath, idStartsWith, initiativePath } from '@/lib/utils'

interface InitiativesPageProps {
  params: Promise<{ slug: string }>
  searchParams: Promise<{
    search?: string
    status?: InitiativeStatus
    /** A Category's key, as the overview's Initiatives section links to it. */
    category?: string
  }>
}

export default async function InitiativesPage({ params, searchParams }: InitiativesPageProps) {
  const t = await getTranslations('initiatives')
  const te = await getTranslations('entities')
  const format = await getFormatter()
  const { idPrefix } = parseUrlSlug((await params).slug)
  const { search, status, category: categoryKey } = await searchParams

  const [entity] = await db.select().from(entities).where(idStartsWith(entities.id, idPrefix))
  if (!entity) notFound()

  const filters = { search, status, category: categoryKey }
  const [initiatives, category] = await Promise.all([
    getFilteredInitiatives(entity.id, filters),
    categoryKey ? getCategoryTitle(categoryKey) : null,
  ])

  return (
    <div>
      <Breadcrumbs
        items={[
          { label: te('breadcrumb'), href: '/entities' },
          { label: entity.name, href: entityPath(entity) },
          { label: t('title') },
        ]}
      />

      <PageHeader
        title={category ? `${t('title')} · ${category}` : t('title')}
        description={t('initiativeCount', { name: entity.name, count: initiatives.length })}
      />

      <div className="mb-6">
        <InitiativesFilterBar path={`${entityPath(entity)}/initiatives`} filters={filters} />
      </div>

      {initiatives.length > 0 ? (
        <div className="divide-y divide-border/50">
          {initiatives.map((initiative) => {
            const date = initiative.endedOn ?? initiative.targetOn
            return (
              <Link
                key={initiative.id}
                href={initiativePath(entity, initiative)}
                className="block hover:bg-accent"
              >
                <InitiativeRow
                  labels={{ overdue: t('overdue'), late: t('late'), overBudget: t('overBudget') }}
                  initiative={{
                    title: initiative.title,
                    tagline: initiative.tagline,
                    status: initiative.status,
                    statusLabel: initiative.status && t(initiative.status),
                    targetLabel:
                      date &&
                      t(initiative.endedOn ? 'endedOn' : 'dueOn', {
                        date: format.dateTime(new Date(date), { dateStyle: 'medium' }),
                      }),
                    overdue: initiative.verdict.timing === 'overdue',
                    late: initiative.verdict.timing === 'late',
                    overBudget: initiative.verdict.budget === 'over',
                    figures: keyFigures(initiative.figures),
                  }}
                />
              </Link>
            )
          })}
        </div>
      ) : (
        <p className="text-muted-foreground">{t('noInitiativesFound')}</p>
      )}
    </div>
  )
}
