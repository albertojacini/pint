export const idea = 'Titles are full-width signs, as on a metro platform: one color per section, docked under the header, naming the next stop.'

import { useEffect } from 'react'
import { ArrowDown } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/cn'
import type { SectionId } from './data'
import { usePage } from './frame'
import { Avatar, EntityActions, FOCUS, Insight, Missing, Related, SectionBody, statsOf, useSectionNav } from './shared'

// One color per section, the same for every Entity: Milano's metro lines, plus the suburban grey.
const LINE: Record<SectionId, { sign: string; ink: string }> = {
  politics: { sign: '#d0202e', ink: '#ffffff' },
  administration: { sign: '#12397d', ink: '#ffffff' },
  financials: { sign: '#00704a', ink: '#ffffff' },
  events: { sign: '#f7b500', ink: '#1c1c1c' },
  performance: { sign: '#7a5ca3', ink: '#ffffff' },
  community: { sign: '#4a5560', ink: '#ffffff' },
}

const SIGN_FONT = 'Archivo, "Helvetica Neue", Helvetica, sans-serif'

function useArchivo() {
  useEffect(() => {
    if (document.getElementById('archivo-font')) return
    const link = document.createElement('link')
    link.id = 'archivo-font'
    link.rel = 'stylesheet'
    link.href = 'https://fonts.googleapis.com/css2?family=Archivo:wght@500;600;700&display=swap'
    document.head.appendChild(link)
  }, [])
}

export function Wayfinding() {
  useArchivo()
  const page = usePage()
  const stops = page.sections.filter((s) => s.state !== 'empty')
  const { ref, go } = useSectionNav(stops.map((s) => s.id))

  return (
    <div ref={ref}>
      <header className="container pb-10 pt-10">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar page={page} className="h-14 w-14 text-2xl" />
          <h1 className="text-3xl font-bold tracking-tight lg:text-5xl" style={{ fontFamily: SIGN_FONT }}>
            {page.name}
          </h1>
          <div className="md:ml-auto">
            <EntityActions entity={page} />
          </div>
        </div>
        <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-2 text-sm">
          {statsOf(page).map((s) => (
            <div key={s.label} className="flex gap-1.5">
              <dt className="text-muted-foreground">{s.label}</dt>
              <dd className="font-semibold tabular-nums">{s.value}</dd>
            </div>
          ))}
        </dl>
        <Related page={page} className="mt-2" />

        {/* The line: every section a stop. Vertical on a phone. */}
        {stops.length > 0 && (
          <nav aria-label="Sezioni" className="mt-10">
            <ol className="flex flex-col md:flex-row">
              {stops.map((s, i) => (
                <li key={s.id} className="relative flex-1 pb-4 pl-7 last:pb-0 md:pb-0 md:pl-0 md:pt-7">
                  {i < stops.length - 1 && (
                    <span
                      aria-hidden
                      className="absolute left-[7px] top-2 h-full w-1 md:left-2 md:top-[7px] md:h-1 md:w-full"
                      style={{ background: LINE[s.id].sign }}
                    />
                  )}
                  <span
                    aria-hidden
                    className="absolute left-0 top-0.5 h-[18px] w-[18px] rounded-full border-4 bg-background md:top-0"
                    style={{ borderColor: LINE[s.id].sign }}
                  />
                  <button type="button" onClick={() => go(s.id)} className={cn('block pr-4 text-left hover:underline', FOCUS)}>
                    <span className="block text-[15px] font-semibold leading-tight" style={{ fontFamily: SIGN_FONT }}>
                      {s.title}
                    </span>
                    {s.figure && <span className="text-sm text-muted-foreground">{s.figure}</span>}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        )}
        <Missing page={page} className="mt-8" />
      </header>

      {stops.map((s, i) => {
        const next = stops[i + 1]
        const { sign, ink } = LINE[s.id]
        return (
          <section key={s.id} data-section={s.id} className="scroll-mt-14">
            <div className="sticky top-14 z-30" style={{ background: sign, color: ink, fontFamily: SIGN_FONT }}>
              <div className="container flex h-14 items-center justify-between gap-4 lg:h-16">
                <h2 className="truncate text-[22px] font-bold tracking-tight lg:text-[28px]">{s.title}</h2>
                {next && (
                  <button
                    type="button"
                    onClick={() => go(next.id)}
                    className={cn('flex shrink-0 items-center gap-1.5 text-sm font-medium hover:underline', FOCUS)}
                  >
                    <span className="sr-only sm:not-sr-only">{next.title}</span>
                    <ArrowDown aria-hidden className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            <div className="container pb-16 pt-8">
              {s.insight && (
                <Insight className={cn('max-w-[70ch] text-base', s.state === 'full' && 'mb-10')}>{s.insight}</Insight>
              )}
              <SectionBody page={page} id={s.id} />
              {s.action && (
                <Link href={s.action.href} className={cn('mt-8 inline-block text-sm font-medium text-link hover:underline', FOCUS)}>
                  {s.action.label}
                </Link>
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}
