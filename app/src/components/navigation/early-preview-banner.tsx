import { useTranslations } from 'next-intl'
import { TriangleAlert } from 'lucide-react'

export function EarlyPreviewBanner() {
  const t = useTranslations('banner')

  return (
    <div className="bg-warning/10 border-b py-1.5">
      <p className="container text-center text-xs leading-5 text-notice flex items-center justify-center gap-2">
        <TriangleAlert className="w-4 h-4 shrink-0" />
        {t('earlyPreview')}
      </p>
    </div>
  )
}
