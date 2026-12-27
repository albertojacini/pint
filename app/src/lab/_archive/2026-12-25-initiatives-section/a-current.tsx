export const idea =
  'What ships today: the same section as Services. Every root Category and its sub-areas with their counts, then four short lists by stage of delivery.'

import { CategorySection } from '@/components/custom-ui/category-section'
import { getDeliveryStage, type DeliveryStage } from '@/lib/domain/initiative-delivery'
import { categories, type Section } from './data'

const LISTS: Array<[DeliveryStage, string, 'targetOn' | 'startedOn' | 'endedOn', 1 | -1]> = [
  ['overdue', 'Late', 'targetOn', 1],
  ['upcoming', 'Coming up', 'targetOn', 1],
  ['under_way', 'Under way', 'startedOn', -1],
  ['ended', 'Ended', 'endedOn', -1],
]

/** The sub-area (the Category directly under a root) of a Category. */
const areaOf = (key: string) => {
  const path = []
  for (let c = categories.find((x) => x.key === key); c; c = categories.find((x) => x.key === c!.parent)) path.unshift(c)
  return path[1]?.key ?? path[0].key
}

const years = (iso: string, today: string) => `${Math.max(1, Math.abs(Math.round((Date.parse(iso) - Date.parse(today)) / 31557600000)))}y`

export function SectionCurrent({ section }: { section: Section }) {
  const count = (area: string) => section.initiatives.filter((i) => areaOf(i.category) === area).length
  return (
    <CategorySection
      title="Projects"
      total={section.initiatives.length}
      roots={section.roots.map((root) => {
        const areas = categories
          .filter((c) => c.parent === root.key)
          .map((c) => ({ key: c.key, title: c.title, count: count(c.key), href: '#' }))
          .filter((a) => a.count > 0)
          .sort((a, b) => b.count - a.count)
        return { ...root, href: '#', total: section.initiatives.filter((i) => i.root === root.key).length, areas }
      })}
      lists={LISTS.map(([stage, title, date, direction]) => ({
        key: stage,
        title,
        items: section.initiatives
          .filter((i) => getDeliveryStage(i, section.today) === stage)
          .sort((a, b) => direction * (a[date] ?? '').localeCompare(b[date] ?? ''))
          .slice(0, 6)
          .map((i) => ({ key: i.slug, title: i.title, href: '#', root: i.root, value: i[date] ? years(i[date]!, section.today) : undefined })),
      })).filter((list) => list.items.length > 0)}
    />
  )
}
