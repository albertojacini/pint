import type { useTranslations } from 'next-intl'
import type { DeliveryVerdict } from '@/lib/domain/initiative-delivery'

/**
 * What went wrong with an Initiative's delivery, worded: late against its
 * deadline, over budget, less than was promised. Nothing when nothing did.
 * @param t the messages of 'initiatives'
 */
export function verdictMarks(
  t: ReturnType<typeof useTranslations<'initiatives'>>,
  verdict: DeliveryVerdict
): string[] {
  return [
    verdict.timing === 'overdue' && t('overdue'),
    verdict.timing === 'late' && t('late'),
    verdict.budget === 'over' && t('overBudget'),
    verdict.scope === 'reduced' && t('reduced'),
  ].filter((mark) => mark !== false)
}
