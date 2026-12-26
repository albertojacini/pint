import { getFormatter, getTranslations } from 'next-intl/server'
import { getInitiativesSection } from '@/lib/actions/initiatives'
import { CategorySection } from '@/components/custom-ui/category-section'
import { ViewAllLink } from '@/components/custom-ui/view-all-link'
import { InitiativesFigures } from './initiatives-figures'
import { InitiativesTimeline } from './initiatives-timeline'
import { distance, entityPath, initiativePath } from '@/lib/utils'

// The overview's lists, in the order they are shown.
const LISTS = [
  { stage: 'overdue', title: 'overdueList' },
  { stage: 'upcoming', title: 'upcomingList' },
  { stage: 'under_way', title: 'underWayList' },
  { stage: 'ended', title: 'endedList' },
] as const

export async function InitiativesSectionLoader({
  entity,
}: {
  entity: { id: string; slug: string }
}) {
  const [section, t] = await Promise.all([
    getInitiativesSection(entity.id),
    getTranslations('initiatives'),
  ])
  const format = await getFormatter()
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium', timeZone: 'UTC' })
  const today = new Date()
  const inOffice = section.terms.filter((term) => new Date(term.termStart) <= today).at(-1)
  const base = `${entityPath(entity)}/initiatives`

  return (
    <CategorySection
      title={t('title')}
      total={section.total}
      action={<ViewAllLink href={base} />}
      lead={
        <div className="space-y-6">
          <InitiativesFigures
            figures={section.figures}
            since={inOffice ? Number(inOffice.termStart.slice(0, 4)) : null}
          />
          <InitiativesTimeline
            today={today.toISOString().slice(0, 10)}
            terms={section.terms.map((term) => ({ key: term.id, start: term.termStart, end: term.termEnd }))}
            items={section.timeline.map(({ id, slug, ...item }) => ({
              ...item,
              key: id,
              href: initiativePath(entity, { id, slug }),
            }))}
          />
        </div>
      }
      roots={section.roots.map((root) => ({
        ...root,
        href: `${base}?category=${root.key}`,
        areas: root.areas.map((area) => ({ ...area, href: `${base}?category=${area.key}` })),
      }))}
      lists={LISTS.map(({ stage, title }) => ({
        key: stage,
        title: t(title),
        items: section.stages[stage].map((i) => ({
          key: i.id,
          title: i.title,
          root: i.root,
          href: initiativePath(entity, i),
          // Among the finished ones, a dropped one says so.
          // One whose deadline moved says how often, and on hover where it first stood.
          value: [
            i.dropped && t('dropped').toLowerCase(),
            i.date && distance(i.date, today),
            i.slip.moves > 0 && t('moved', { moves: i.slip.moves }),
          ]
            .filter(Boolean)
            .join(' · '),
          hint:
            [
              i.date && day(i.date),
              i.slip.moves > 0 && i.slip.firstDeadline && t('firstPromised', { date: day(i.slip.firstDeadline) }),
            ]
              .filter(Boolean)
              .join(', ') || undefined,
        })),
      })).filter((list) => list.items.length > 0)}
    />
  )
}
