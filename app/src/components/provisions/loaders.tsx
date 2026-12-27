import { getTranslations } from 'next-intl/server'
import {
  getProvisionTreeByEntity,
  getProvisionsSection,
} from '@/lib/actions/provisions'
import { ProvisionTree } from '@/components/provisions/provision-tree'
import { CategorySection } from '@/components/custom-ui/category-section'
import { ViewAllLink } from '@/components/custom-ui/view-all-link'
import { getCoverage } from '@/lib/actions/coverage'
import { coverageNote, type SectionItem } from '@/lib/domain/category-section'
import { distance, entityPath, provisionPath } from '@/lib/utils'

// --- ProvisionsSectionLoader ---

export async function ProvisionsSectionLoader({
  entity,
}: {
  entity: { id: string; slug: string }
}) {
  const [section, coverage, t, tp] = await Promise.all([
    getProvisionsSection(entity.id),
    getCoverage(entity.id),
    getTranslations('entities'),
    getTranslations('provisions'),
  ])
  const today = new Date()
  const note = (root: string) => {
    const key = coverageNote(coverage.find((c) => c.key === root))
    return key && t(key)
  }
  const base = `${entityPath(entity)}/provisions`

  const item = (i: SectionItem, value: (date: string) => string) => ({
    key: i.id,
    title: i.title,
    root: i.root,
    href: provisionPath(entity, i),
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
    <CategorySection
      title={tp('title')}
      total={section.total}
      action={<ViewAllLink href={base} />}
      roots={section.roots.map((root) => ({
        ...root,
        note: note(root.key),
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
