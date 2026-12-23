import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'

/** The link at the end of a section's title line, to the page with all it has. */
export function ViewAllLink({ href }: { href: string }) {
  const t = useTranslations('entities')
  return (
    <Link href={href} className="shrink-0 text-sm text-link hover:underline">
      {t('viewAll')}
    </Link>
  )
}
