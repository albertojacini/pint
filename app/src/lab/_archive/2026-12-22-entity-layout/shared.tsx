// What the variants share: the sections' contents (the shipped components, so
// that only the layout changes between variants), the insight as plain text,
// and in-page navigation.
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { Sparkles } from 'lucide-react'
import { CouncilDots } from '@/components/administrations/council-dots'
import { ElectionCard, NextElectionCard } from '@/components/administrations/election-cards'
import { ExecutiveMembers } from '@/components/administrations/executive-members'
import { TrendChart } from '@/components/custom-ui/charts/trend-chart'
import { EntityActions } from '@/components/entities/entity-actions'
import type { FinancialOverviewData } from '@/components/entities/financial-overview'
import { Link } from '@/i18n/navigation'
import { EventHeatmap } from '@/components/events/event-heatmap'
import { EventList } from '@/components/events/event-list'
import { ProvisionsSection } from '@/components/provisions/provisions-section'
import { MarkdownContent } from '@/components/custom-ui/markdown-content'
import { cn } from '@/lib/cn'
import { relevantEvents, totalOf, type EntityEvent, type EntityPage, type SectionId } from './data'

/** A group inside a section, with its title. Each variant can bring its own. */
export type Group = ComponentType<{ title: string; children: ReactNode }>

const DefaultGroup: Group = ({ title, children }) => (
  <div>
    <h3 className="mb-2.5 text-sm font-semibold">{title}</h3>
    {children}
  </div>
)

export const heatmapData = (events: EntityEvent[]) => events.map((e) => ({ date: new Date(e.date), value: 1 }))

/** The data of a section, without its title or insight. Nothing for one without data. */
export function SectionBody({ page, id, Group = DefaultGroup }: { page: EntityPage; id: SectionId; Group?: Group }) {
  const { politics, provisions, financials, events } = page
  if (id === 'politics' && politics) {
    return (
      <div className="space-y-8">
        <Group title="Consiglio comunale">
          <CouncilDots composition={politics.council} />
        </Group>
        <Group title="Giunta comunale">
          <ExecutiveMembers members={politics.members} variant="grid-minimal" />
        </Group>
        <Group title="Elezioni">
          <NextElectionCard date={politics.nextElection} />
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {politics.elections.map((e) => (
              <ElectionCard key={e.date} election={e} />
            ))}
          </div>
        </Group>
      </div>
    )
  }
  if (id === 'administration' && provisions.total > 0) return <ProvisionsSection {...provisions} />
  if (id === 'financials' && financials) return <Finances data={financials} />
  if (id === 'events' && events.length > 0) {
    return (
      <div className="space-y-8">
        <Heatmap events={events} />
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          <Group title="Più rilevanti">
            <EventList events={relevantEvents(events)} layout="vertical" />
          </Group>
          <Group title="Più recenti">
            <EventList events={events.slice(0, 6)} layout="vertical" />
          </Group>
        </div>
      </div>
    )
  }
  return null
}

const millions = (n: number) =>
  n >= 1000 ? `€${(n / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} mld` : `€${Math.round(n)} mln`

/** The shipped FinancialTrends in two columns: its rows are wider than a third of these layouts, or a phone. */
function Finances({ data }: { data: FinancialOverviewData }) {
  const years = data.years.map((y) => (y.type === 'forecast' ? `${y.year}*` : `${y.year}`))
  const latest = data.years.at(-1)!
  return (
    <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
      {(['revenue', 'expense'] as const).map((type) => (
        <div key={type} className="min-w-0">
          <TrendChart
            label={type === 'revenue' ? 'Entrate' : 'Spese'}
            values={data.years.map((y) => totalOf(data, y.year, type))}
            years={years}
          />
          <dl className="mt-2 divide-y px-4 text-sm">
            {latest.items
              .filter((i) => i.type === type)
              .map((i) => (
                <div key={i.label} className="flex justify-between gap-4 py-2">
                  <dt className="text-muted-foreground">{i.label}</dt>
                  <dd className="font-medium tabular-nums">{millions(i.amount)}</dd>
                </div>
              ))}
          </dl>
        </div>
      ))}
    </div>
  )
}

/** Twelve months, scrolled to the latest: the shipped one starts at the oldest on a phone. */
function Heatmap({ events }: { events: EntityEvent[] }) {
  const ref = useRef<HTMLDivElement>(null)
  // Stable: the shipped heatmap repaints whenever these change identity.
  const [data] = useState(() => heatmapData(events))
  const [start] = useState(() => new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth() - 11, 2)))
  useEffect(() => {
    const timer = setTimeout(() => {
      const scroller = ref.current?.firstElementChild
      if (scroller) scroller.scrollLeft = scroller.scrollWidth
    }, 300)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div ref={ref}>
      <EventHeatmap data={data} startDate={start} range={12} />
    </div>
  )
}

/** The written summary as text, not a box; the sparkle still says it is generated. */
export function Insight({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn('text-sm leading-relaxed text-muted-foreground', className)}>
      <Sparkles aria-label="Sintesi generata" className="float-left mr-1.5 mt-[0.3em] h-3.5 w-3.5 opacity-70" />
      <MarkdownContent content={children} className="[&_strong]:font-semibold [&_strong]:text-foreground" />
    </div>
  )
}

const compact = (n: number) => n.toLocaleString('it-IT', { notation: 'compact', maximumFractionDigits: 1 })
const plain = (n: number) => n.toLocaleString('it-IT')

export function statsOf({ population, stats }: EntityPage) {
  return [
    { label: 'Abitanti', value: compact(population) },
    ...(stats
      ? [
          { label: 'Superficie', value: `${plain(stats.area)} km²` },
          { label: 'Densità', value: `${plain(stats.density)}/km²` },
          { label: 'PIL pro capite', value: `€${plain(stats.gdpPerCapita)}` },
          { label: 'Disoccupazione', value: `${plain(stats.unemploymentRate)}%` },
          { label: 'Povertà', value: `${plain(stats.povertyRate)}%` },
        ]
      : []),
  ]
}

export function Avatar({ page, className }: { page: EntityPage; className?: string }) {
  return page.avatar ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={page.avatar} alt="" className={cn('shrink-0 rounded-full object-cover', className)} />
  ) : (
    <span className={cn('flex shrink-0 items-center justify-center rounded-full bg-muted font-semibold text-muted-foreground', className)}>
      {page.name.charAt(0)}
    </span>
  )
}

/** The Entities it belongs to or contains. */
export function Related({ page, className }: { page: EntityPage; className?: string }) {
  return (
    <p className={cn('text-sm text-muted-foreground', className)}>
      Enti correlati:{' '}
      {page.related.map((name, i) => (
        <span key={name}>
          {i > 0 && ', '}
          <Link href="/entities" className="text-link hover:underline">
            {name}
          </Link>
        </span>
      ))}
    </p>
  )
}

export { EntityActions }

/** "Politica, Eventi e Comunità Pint". */
export const listOf = (titles: string[]) => new Intl.ListFormat('it').format(titles)

/** Sections with nothing in them, said once instead of one empty section each. */
export function Missing({ page, className }: { page: EntityPage; className?: string }) {
  const titles = page.sections.filter((s) => s.state === 'empty').map((s) => s.title)
  if (titles.length === 0) return null
  return (
    <p className={cn('text-sm text-muted-foreground', className)}>
      Non abbiamo ancora dati su {listOf(titles.map((t) => (t === 'Comunità Pint' ? t : t.toLowerCase())))}.
    </p>
  )
}

/**
 * Jumping to a section and knowing which one is being read. It looks sections
 * up inside `ref` by `data-section` rather than by id, since the compare
 * stories hold the same page many times.
 */
export function useSectionNav(ids: SectionId[]) {
  const ref = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<SectionId | undefined>(ids[0])
  const key = ids.join()

  useEffect(() => {
    const root = ref.current!
    const view = root.ownerDocument.defaultView!
    const update = () => {
      const passed = Array.from(root.querySelectorAll<HTMLElement>('[data-section]')).filter(
        (el) => el.getBoundingClientRect().top < view.innerHeight * 0.35
      )
      setActive((passed.at(-1)?.dataset.section ?? key.split(',')[0]) as SectionId)
    }
    update()
    view.addEventListener('scroll', update, { passive: true })
    return () => view.removeEventListener('scroll', update)
  }, [key])

  const go = useCallback((id: SectionId) => {
    const el = ref.current!.querySelector(`[data-section="${id}"]`)!
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
  }, [])

  return { ref, active, go }
}

export const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current'
