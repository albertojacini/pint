// The headline numbers of an Entity's Initiatives, on one line: how many are
// open, how many of those with a deadline are past it, how many the
// Administration in office delivered. Counts with their base, never a rate. A
// number with nothing behind it is left out.
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import type { DeliveryFigures } from '@/lib/domain/initiative-delivery'

export type InitiativesFiguresProps = {
  figures: DeliveryFigures
  /** The year the Administration in office started; null when there is none. */
  since: number | null
}

function Figure({ value, children }: { value: ReactNode; children: ReactNode }) {
  return (
    <span className="whitespace-nowrap">
      <span className="text-lg font-semibold tabular-nums leading-6">{value}</span> {children}
    </span>
  )
}

export function InitiativesFigures({ figures, since }: InitiativesFiguresProps) {
  const t = useTranslations('initiatives')
  if (figures.known === 0) return null
  return (
    <div className="flex flex-wrap items-baseline gap-x-8 gap-y-1 text-sm">
      <Figure value={figures.open}>{t('figureOpen')}</Figure>
      {figures.openWithDeadline > 0 && (
        <Figure value={figures.overdue}>
          {t('figureOverdue', { total: figures.openWithDeadline })}
        </Figure>
      )}
      {figures.deliveredInTerm !== null && since !== null && (
        <Figure value={figures.deliveredInTerm}>{t('figureDelivered', { year: since })}</Figure>
      )}
    </div>
  )
}
