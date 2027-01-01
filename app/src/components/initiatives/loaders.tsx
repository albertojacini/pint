import { getTranslations } from 'next-intl/server'
import { getInitiativesSection } from '@/lib/actions/initiatives'
import { getCoverage } from '@/lib/actions/coverage'
import { coverageNote } from '@/lib/domain/category-section'
import { CategorySection } from '@/components/custom-ui/category-section'
import { ViewAllLink } from '@/components/custom-ui/view-all-link'
import { InitiativesFigures } from './initiatives-figures'
import { InitiativesTimeline } from './initiatives-timeline'
import { slipFacts } from './slip'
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
  const [section, coverage, t, te, tr] = await Promise.all([
    getInitiativesSection(entity.id),
    getCoverage(entity.id),
    getTranslations('initiatives'),
    getTranslations('entities'),
    getTranslations('rootCategories'),
  ])
  const today = new Date()
  const note = (root: string) => {
    const key = coverageNote(coverage, root)
    return key && te(key)
  }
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
            // Another Entity is another timeline: nothing laid out for one stays for the next.
            key={entity.id}
            today={today.toISOString().slice(0, 10)}
            terms={section.terms.map((term) => ({ key: term.id, leader: term.leader, start: term.termStart, end: term.termEnd }))}
            items={section.timeline.map(({ id, slug, root, ...item }) => ({
              ...item,
              root: root && { key: root.key, title: tr(root.key as Parameters<typeof tr>[0]) },
              key: id,
              href: initiativePath(entity, { id, slug }),
            }))}
          />
        </div>
      }
      roots={section.roots.map((root) => ({
        ...root,
        note: note(root.key),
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
          // One whose deadline moved says so.
          value: [
            i.dropped && t('dropped').toLowerCase(),
            i.date && distance(i.date, today),
            ...slipFacts(t, i.slip, i.targetOn, (iso) => iso.slice(0, 4)),
          ]
            .filter(Boolean)
            .join(' · '),
          hint: i.date ?? undefined,
        })),
      })).filter((list) => list.items.length > 0)}
    />
  )
}
