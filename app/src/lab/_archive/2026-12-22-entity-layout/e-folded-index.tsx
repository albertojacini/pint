export const idea = 'The page opens as an index: each title is followed by what it found, and the section unfolds in place when opened.'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/cn'
import type { SectionId } from './data'
import { usePage } from './frame'
import { Avatar, EntityActions, FOCUS, Insight, Missing, Related, SectionBody, statsOf } from './shared'

export function FoldedIndex() {
  const page = usePage()
  const shown = page.sections.filter((s) => s.state !== 'empty')
  const [open, setOpen] = useState<SectionId[]>([])
  const allOpen = open.length === shown.length
  const toggle = (id: SectionId) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]))

  return (
    <div className="container pb-20 pt-10 lg:pt-14">
      <header className="mb-10 lg:mb-14">
        <h1 className="flex items-center gap-4 text-3xl font-semibold tracking-tight lg:text-[44px] lg:leading-tight">
          <Avatar page={page} className="h-12 w-12 text-2xl lg:h-16 lg:w-16" />
          {page.name}
        </h1>
        <dl className="mt-5 flex flex-wrap gap-x-7 gap-y-1.5">
          {statsOf(page).map((s) => (
            <div key={s.label} className="flex gap-1.5">
              <dt className="text-muted-foreground">{s.label}</dt>
              <dd className="font-medium tabular-nums">{s.value}</dd>
            </div>
          ))}
        </dl>
        <Related page={page} className="mt-2 text-base" />
        <div className="mt-5">
          <EntityActions entity={page} />
        </div>
      </header>

      {shown.length > 1 && (
        <div className="mb-2 flex justify-end">
          <button
            type="button"
            onClick={() => setOpen(allOpen ? [] : shown.map((s) => s.id))}
            className={cn('text-sm text-link hover:underline', FOCUS)}
          >
            {allOpen ? 'Chiudi tutte' : 'Apri tutte'}
          </button>
        </div>
      )}

      {shown.map((s) => {
        const isOpen = open.includes(s.id)
        return (
          <section key={s.id} className="border-t last:border-b">
            {/* An open title stays at hand, so a long section can be closed from anywhere in it. */}
            <h2 className={cn('bg-background', isOpen && 'sticky top-14 z-30')}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggle(s.id)}
                className={cn('group flex w-full items-start justify-between gap-6 py-5 text-left lg:py-6', FOCUS)}
              >
                <span className="text-xl font-semibold leading-snug tracking-tight lg:text-[28px]">
                  <span className="mr-[0.5em] group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4">{s.title}</span>
                  <span className="font-normal text-muted-foreground">{s.finding ?? 'per ora solo una sintesi'}</span>
                </span>
                <Plus
                  aria-hidden
                  className={cn('mt-1 h-5 w-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none lg:mt-2', isOpen && 'rotate-45')}
                />
              </button>
            </h2>
            {isOpen && (
              <div className="pb-12 pt-2 duration-200 animate-in fade-in motion-reduce:animate-none">
                {s.insight && <Insight className={cn('max-w-[70ch] text-base', s.state === 'full' && 'mb-10')}>{s.insight}</Insight>}
                <SectionBody page={page} id={s.id} />
                {s.action && (
                  <Link href={s.action.href} className={cn('mt-8 inline-block text-sm text-link hover:underline', FOCUS)}>
                    {s.action.label}
                  </Link>
                )}
              </div>
            )}
          </section>
        )
      })}
      <Missing page={page} className="mt-6" />
    </div>
  )
}
