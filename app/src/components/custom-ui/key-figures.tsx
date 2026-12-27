// The key figures of a Provision or an Initiative, plain: a label, the number
// with its unit, then the day it refers to and its source. How they should
// look is a question for the lab.
import { useFormatter, useTranslations } from 'next-intl'
import { cn } from '@/lib/cn'
import { sourceLabel } from '@/lib/domain/record-sources'
import type { Figure } from '@/lib/domain/figures'

/** A Figure's number, in the reader's format, with its unit. */
export function FigureAmount({ figure }: { figure: Pick<Figure, 'value' | 'unit'> }) {
  const format = useFormatter()
  return (
    <>
      {format.number(figure.value)} {figure.unit}
    </>
  )
}

interface KeyFiguresProps {
  // In the order shown (keyFigures)
  figures: Figure[]
  // On a card: smaller, and only the first few
  compact?: boolean
  // False inside a card that is itself a link: the source is named, not linked
  linked?: boolean
  className?: string
}

const COMPACT = 4

export function KeyFigures({ figures, compact = false, linked = true, className }: KeyFiguresProps) {
  const t = useTranslations('figures')
  const format = useFormatter()
  if (figures.length === 0) return null

  return (
    <div className={cn('grid grid-cols-2', compact ? 'gap-1.5' : 'gap-4 sm:grid-cols-3', className)}>
      {(compact ? figures.slice(0, COMPACT) : figures).map((figure) => {
        const { source } = figure
        const name = source && (source.publisher ?? sourceLabel(source))
        return (
          <div key={figure.id} className="min-w-0">
            <div className="text-xs text-muted-foreground">{figure.label}</div>
            <div className={cn('font-semibold', compact ? 'text-sm' : 'text-lg')}>
              <FigureAmount figure={figure} />
            </div>
            <div className="text-xs text-muted-foreground">
              {t('asOf', { day: format.dateTime(new Date(figure.day!), { dateStyle: 'medium', timeZone: 'UTC' }) })}
              {name && ' · '}
              {name && linked && source.url ? (
                <a
                  href={source.url}
                  title={source.title ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline"
                >
                  {name}
                </a>
              ) : (
                name
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
