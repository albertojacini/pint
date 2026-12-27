import { useFormatter, useTranslations } from 'next-intl'
import { Muted } from '@/components/custom-ui/typography'

/** The day Pint last looked at a Provision or an Initiative; nothing when it never has, or once the record is over and cannot go stale. */
export function CheckDay({ day, over }: { day: string | null; over: boolean }) {
  const t = useTranslations('common')
  const format = useFormatter()
  if (!day || over) return null
  return <Muted>{t('checkedOn', { day: format.dateTime(new Date(day), { dateStyle: 'medium', timeZone: 'UTC' }) })}</Muted>
}
