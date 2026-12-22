import { getTranslations } from 'next-intl/server'
import {
  getProvisionTreeByEntity,
  getProvisionsSection,
  type SectionItem,
} from '@/lib/actions/provisions'
import { ProvisionTree } from '@/components/provisions/provision-tree'
import { ProvisionsSection } from '@/components/provisions/provisions-section'
import { entityPath, initiativePath, provisionPath } from '@/lib/utils'

// --- ProvisionsSectionLoader ---

/** How far a date is from today, in the largest unit that fits: "5d", "3w", "2mo", "1y". */
function distance(date: string, today: Date) {
  const days = Math.abs(Math.round((new Date(date).getTime() - today.getTime()) / 86_400_000))
  if (days < 14) return `${days}d`
  if (days < 60) return `${Math.round(days / 7)}w`
  if (days < 365) return `${Math.round(days / 30)}mo`
  return `${Math.round(days / 365)}y`
}

export async function ProvisionsSectionLoader({
  entity,
}: {
  entity: { id: string; slug: string }
}) {
  const [section, t, tp] = await Promise.all([
    getProvisionsSection(entity.id),
    getTranslations('entities'),
    getTranslations('provisions'),
  ])
  const today = new Date()
  const base = `${entityPath(entity)}/provisions`

  const item = (i: SectionItem, value: (date: string) => string) => ({
    key: i.id,
    title: i.title,
    root: i.root,
    href: i.kind === 'provision' ? provisionPath(entity, i) : initiativePath(entity, i),
    ...(i.date ? { value: value(i.date), hint: i.date } : {}),
  })

  const lists = [
    {
      key: 'relevant',
      title: t('mostRelevant'),
      items: section.relevant.map((i) => item(i, () => '')),
    },
    {
      key: 'recent',
      title: t('recentProvisions'),
      items: section.recent.map((i) => item(i, (d) => distance(d, today))),
    },
    {
      key: 'upcoming',
      title: t('upcomingProvisions'),
      items: section.upcoming.map((i) => item(i, (d) => distance(d, today))),
    },
  ].filter((list) => list.items.length > 0)

  return (
    <ProvisionsSection
      title={tp('title')}
      total={section.total}
      roots={section.roots.map((root) => ({
        ...root,
        href: `${base}?category=${root.key}`,
        areas: root.areas.map((area) => ({ ...area, href: `${base}?category=${area.key}` })),
      }))}
      lists={lists}
    />
  )
}

// --- ProvisionTreeLoader ---

interface ProvisionTreeLoaderProps {
  entityId: string
  entitySlug: string
}

export async function ProvisionTreeLoader({ entityId, entitySlug }: ProvisionTreeLoaderProps) {
  const tree = await getProvisionTreeByEntity(entityId)

  return <ProvisionTree nodes={tree} entity={{ id: entityId, slug: entitySlug }} />
}
