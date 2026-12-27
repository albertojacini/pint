import type { useTranslations } from 'next-intl'
import type { DeliverySlip } from '@/lib/domain/initiative-delivery'

/**
 * How far a deadline has slipped, worded: where it first stood, unless that is
 * where it stands today, and how many times it moved. Nothing when it never did.
 * @param t the messages of 'initiatives'
 */
export function slipFacts(
  t: ReturnType<typeof useTranslations<'initiatives'>>,
  { firstDeadline, moves }: DeliverySlip,
  targetOn: string | null,
  worded: (day: string) => string
): string[] {
  if (moves === 0) return []
  return [
    ...(firstDeadline && firstDeadline !== targetOn ? [t('firstPromised', { date: worded(firstDeadline) })] : []),
    t('moved', { moves }),
  ]
}
