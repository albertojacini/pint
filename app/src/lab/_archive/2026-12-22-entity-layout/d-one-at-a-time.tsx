export const idea = 'The Entity stays on the left with its sections and a figure for each; the right shows only the section you pick.'

import { useState } from 'react'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/cn'
import type { Section, SectionId } from './data'
import { usePage } from './frame'
import { Avatar, EntityActions, FOCUS, Insight, Related, SectionBody, statsOf } from './shared'

function Picker({ sections, current, onPick }: { sections: Section[]; current?: SectionId; onPick: (id: SectionId) => void }) {
  return (
    <nav
      aria-label="Sezioni"
      className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:px-0"
    >
      {sections.map((s) => (
        <button
          key={s.id}
          type="button"
          disabled={s.state === 'empty'}
          aria-current={s.id === current ? 'page' : undefined}
          onClick={() => onPick(s.id)}
          className={cn(
            'flex shrink-0 items-baseline justify-between gap-3 rounded-md px-3 py-2 text-left text-sm',
            FOCUS,
            s.id === current ? 'bg-foreground font-medium text-background' : 'hover:bg-muted',
            s.state === 'empty' && 'text-muted-foreground/60 hover:bg-transparent'
          )}
        >
          {s.title}
          <span className={cn('hidden shrink-0 text-xs tabular-nums lg:inline', s.id === current ? 'text-background/70' : 'text-muted-foreground')}>
            {s.state === 'empty' ? 'nessun dato' : s.figure}
          </span>
        </button>
      ))}
    </nav>
  )
}

export function OneAtATime() {
  const page = usePage()
  const [current, setCurrent] = useState(page.sections.find((s) => s.state !== 'empty')?.id)
  const section = page.sections.find((s) => s.id === current)

  return (
    <div className="container lg:grid lg:grid-cols-[264px_1fr] lg:gap-14">
      <aside className="pt-8 lg:border-r lg:pr-6">
        <div className="lg:sticky lg:top-[88px] lg:pb-8">
          <div className="flex items-center gap-3 lg:block">
            <Avatar page={page} className="h-12 w-12 text-xl lg:h-16 lg:w-16 lg:text-3xl" />
            <h1 className="text-2xl font-semibold leading-tight tracking-tight lg:mt-3">{page.name}</h1>
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-x-4 gap-y-2 text-[13px] lg:block lg:space-y-1">
            {statsOf(page).map((s) => (
              <div key={s.label} className="lg:flex lg:justify-between">
                <dt className="text-muted-foreground">{s.label}</dt>
                <dd className="font-medium tabular-nums">{s.value}</dd>
              </div>
            ))}
          </dl>
          <Related page={page} className="mt-3 text-[13px]" />
          <div className="mt-4 lg:hidden">
            <EntityActions entity={page} />
          </div>
          <div className="mt-6 hidden lg:block">
            <Picker sections={page.sections} current={current} onPick={setCurrent} />
          </div>
        </div>
      </aside>

      <div className="sticky top-14 z-30 mt-5 border-y bg-background py-1.5 lg:hidden">
        <Picker sections={page.sections} current={current} onPick={setCurrent} />
      </div>

      <main className="relative min-w-0 pb-20 pt-8 lg:min-h-[calc(100vh-56px)]">
        <div className="absolute right-0 top-10 hidden lg:block">
          <EntityActions entity={page} />
        </div>
        {section ? (
          <section key={section.id}>
            <div className="mb-8">
              <h2 className="text-3xl font-semibold tracking-tight lg:text-4xl">{section.title}</h2>
              {section.insight && <Insight className="mt-4 max-w-[70ch] text-base">{section.insight}</Insight>}
              {section.action && (
                <Link href={section.action.href} className={cn('mt-4 inline-block text-sm text-link hover:underline', FOCUS)}>
                  {section.action.label}
                </Link>
              )}
            </div>
            <SectionBody page={page} id={section.id} />
          </section>
        ) : (
          <p className="max-w-prose text-muted-foreground">Non abbiamo ancora dati su {page.name}.</p>
        )}
      </main>
    </div>
  )
}
