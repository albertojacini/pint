// What changed lately in an Entity and what is planned or due soon, plain: two
// lists, one line per point with its day and its record. How it should look is
// a question for the lab.
import { useTranslations } from 'next-intl'
import { PointDay, PointLabel } from '@/components/custom-ui/record-timeline'
import { RuledSubsection } from '@/components/custom-ui/ruled-section'
import { SectionL3Title } from '@/components/custom-ui/typography'
import { Link } from '@/i18n/navigation'
import type { TimelinePoint } from '@/lib/domain/timeline'

type Item = { title: string; href: string; currency: string | null; point: TimelinePoint }

interface EntityPointsProps {
  // Latest first
  recent: Item[]
  // Soonest first
  coming: Item[]
}

export function EntityPoints({ recent, coming }: EntityPointsProps) {
  const t = useTranslations('timeline')
  const lists = [
    { key: 'recent', title: t('recent'), items: recent },
    { key: 'coming', title: t('coming'), items: coming },
  ].filter((list) => list.items.length > 0)
  if (lists.length === 0) return null

  return (
    <RuledSubsection title={t('aroundToday')}>
      <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
        {lists.map((list) => (
          <div key={list.key} className="min-w-0">
            <SectionL3Title>{list.title}</SectionL3Title>
            <ol className="divide-y divide-border/50 text-sm">
              {list.items.map(({ title, href, currency, point }) => (
                <li key={`${href} ${point.id}`} className="py-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link href={href} className="min-w-0 truncate font-medium hover:underline">
                      {title}
                    </Link>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      <PointDay point={point} />
                    </span>
                  </div>
                  <div className="text-muted-foreground">
                    <PointLabel point={point} currency={currency} />
                  </div>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </RuledSubsection>
  )
}
