import { useTranslations } from 'next-intl'
import { Muted } from '@/components/custom-ui/typography'

/** The other names a Provision or an Initiative goes by, in one line under its title. */
export function OtherNames({ names }: { names: string[] }) {
  const t = useTranslations('common')
  if (names.length === 0) return null
  return <Muted>{t('alsoKnownAs', { names: names.join(', ') })}</Muted>
}
