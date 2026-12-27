// The timeline of a Provision or an Initiative, plain: one line per point,
// oldest first, what is only planned set apart. How it should look is a
// question for the lab.
import { useFormatter, useTranslations } from 'next-intl'
import { cn } from '@/lib/cn'
import type { TimelinePoint } from '@/lib/domain/timeline'

interface PointProps {
  point: TimelinePoint
  // Of the record's costs, ISO 4217; null when it has none
  currency: string | null
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** What a point says, in the reader's language: its description, else its kind or the value that moved. */
export function PointLabel({ point, currency }: PointProps) {
  const t = useTranslations('timeline')
  const format = useFormatter()

  const worded = (value: string) => {
    if (point.field === 'status') return t(`statuses.${value}`)
    if (point.field === 'planned_cost' && currency) {
      return format.number(Number(value), { style: 'currency', currency, maximumFractionDigits: 0 })
    }
    if (DAY.test(value)) return format.dateTime(new Date(value), { dateStyle: 'medium', timeZone: 'UTC' })
    return value
  }

  const moved = [point.oldValue, point.newValue].filter((v) => v !== null).map(worded).join(' → ')
  const says =
    point.description ??
    // A Change with no description is one the Edits module wrote: its field says what moved.
    (point.field ? t(`fields.${point.field}`) : t(`kinds.${point.kind}`))

  return (
    <>
      {says}
      {moved && `: ${moved}`}
      {point.initiative && (
        <span className="text-muted-foreground"> · {t('via', { initiative: point.initiative })}</span>
      )}
    </>
  )
}

/** The day of a point, saying when it is only the day Pint saw it. */
export function PointDay({ point }: { point: TimelinePoint }) {
  const t = useTranslations('timeline')
  const format = useFormatter()
  const day = format.dateTime(new Date(point.day), { dateStyle: 'medium', timeZone: 'UTC' })
  return <time dateTime={point.day}>{point.seen ? t('seen', { day }) : day}</time>
}

interface RecordTimelineProps {
  points: TimelinePoint[]
  currency?: string | null
  className?: string
}

export function RecordTimeline({ points, currency = null, className }: RecordTimelineProps) {
  const t = useTranslations('timeline')
  return (
    <ol className={cn('divide-y divide-border/50', className)}>
      {points.map((point) => (
        <li key={point.id} className="py-2 flex flex-wrap items-baseline gap-x-3 text-sm">
          <span className="w-32 shrink-0 text-xs text-muted-foreground">
            <PointDay point={point} />
          </span>
          <span className={cn('min-w-0 flex-1', point.planned && 'text-muted-foreground')}>
            <PointLabel point={point} currency={currency} />
            {point.planned && <span className="text-xs"> · {t('planned')}</span>}
          </span>
          {point.administration && (
            <span className="text-xs text-muted-foreground">{point.administration.name}</span>
          )}
        </li>
      ))}
    </ol>
  )
}
