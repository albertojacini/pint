export const idea = 'Titles move to a left margin with their summary, and stay in view while the data scrolls past on the right.'

import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/cn'
import { usePage } from './frame'
import { Avatar, EntityActions, FOCUS, Insight, Missing, Related, SectionBody, statsOf, useSectionNav } from './shared'

export function SideHeadings() {
  const page = usePage()
  const shown = page.sections.filter((s) => s.state !== 'empty')
  const { ref, go } = useSectionNav(shown.map((s) => s.id))

  return (
    <div ref={ref} className="container pb-20 pt-10">
      <header className="grid gap-x-12 gap-y-6 pb-10 lg:grid-cols-[260px_1fr]">
        <Avatar page={page} className="h-16 w-16 text-2xl lg:h-24 lg:w-24 lg:text-4xl" />
        <div>
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <h1 className="text-3xl font-semibold tracking-tight lg:text-[40px] lg:leading-tight">{page.name}</h1>
            <EntityActions entity={page} />
          </div>
          <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
            {statsOf(page).map((s) => (
              <div key={s.label}>
                <dt className="text-xs text-muted-foreground">{s.label}</dt>
                <dd className="text-base font-medium tabular-nums">{s.value}</dd>
              </div>
            ))}
          </dl>
          <Related page={page} className="mt-4" />
          {shown.length > 0 && (
            <nav aria-label="Sezioni" className="mt-6 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
              {shown.map((s) => (
                <button key={s.id} type="button" onClick={() => go(s.id)} className={cn('text-link hover:underline', FOCUS)}>
                  {s.title}
                </button>
              ))}
            </nav>
          )}
        </div>
      </header>

      {shown.map((s) => (
        <section
          key={s.id}
          data-section={s.id}
          className="grid scroll-mt-14 gap-x-12 gap-y-6 border-t border-foreground/25 py-8 lg:grid-cols-[260px_1fr] lg:py-10"
        >
          <div>
            <div className="lg:sticky lg:top-24">
              <h2 className="text-2xl font-semibold leading-tight tracking-tight">{s.title}</h2>
              {/* With no data to show, the summary is the content and takes the main column. */}
              {s.state === 'full' && s.insight && <Insight className="mt-3 max-w-prose text-[13px]">{s.insight}</Insight>}
              {s.action && (
                <Link href={s.action.href} className={cn('mt-4 inline-block text-sm text-link hover:underline', FOCUS)}>
                  {s.action.label}
                </Link>
              )}
            </div>
          </div>
          <div className="min-w-0">
            {s.state === 'full' ? <SectionBody page={page} id={s.id} /> : <Insight className="max-w-prose text-base">{s.insight!}</Insight>}
          </div>
        </section>
      ))}
      <Missing page={page} className="border-t border-foreground/25 pt-6" />
    </div>
  )
}
