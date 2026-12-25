// The second round: a section made of a few small widgets, each read at a
// glance, instead of one timeline. Shared by F onward: the section's shell
// (four numbers on top, short lists below), the popover, and the widgets a
// variant picks from.
import { createContext, useContext, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { RuledSubsection } from '@/components/custom-ui/ruled-section'
import { cn } from '@/lib/cn'
import { toYear, type Initiative, type Section } from './data'
import { Facts, InitiativePopover, TINT_BG, day, isLate, isOpen, money, recordOf, sentence, short, tint } from './shared'

// ── Popover ──────────────────────────────────────────────────────────

const POP_WIDTH = 300
type Show = (anchor: Element, content: ReactNode) => void
const PopContext = createContext<{ show: Show; hide: () => void }>(null!)

function PopArea({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null)
  const [pop, setPop] = useState<{ left: number; top: number; content: ReactNode } | null>(null)
  const show: Show = (anchor, content) => {
    const a = anchor.getBoundingClientRect()
    const o = outer.current!.getBoundingClientRect()
    setPop({ left: Math.min(Math.max(0, a.left - o.left), Math.max(0, o.width - POP_WIDTH)), top: a.bottom - o.top + 8, content })
  }
  return (
    <PopContext.Provider value={{ show, hide: () => setPop(null) }}>
      <div ref={outer} className="relative">
        {children}
        {pop && (
          <div role="tooltip" className="pointer-events-none absolute z-20 rounded-md border bg-background p-3 text-xs leading-4 shadow-lg" style={{ left: pop.left, top: pop.top, width: POP_WIDTH }}>
            {pop.content}
          </div>
        )}
      </div>
    </PopContext.Provider>
  )
}

/** Shows a popover on hover and focus; on a touch screen on the first tap. Clicks go nowhere in the lab. */
function usePop(content: () => ReactNode) {
  const { show, hide } = useContext(PopContext)
  const shown = useRef(false)
  const open = (el: Element) => {
    shown.current = true
    show(el, content())
  }
  const close = () => {
    shown.current = false
    hide()
  }
  return {
    onMouseEnter: (e: MouseEvent) => open(e.currentTarget),
    onMouseLeave: close,
    onFocus: (e: { currentTarget: Element }) => open(e.currentTarget),
    onBlur: close,
    onClick: (e: MouseEvent) => {
      e.preventDefault()
      if (window.matchMedia('(hover: none)').matches && !shown.current) open(e.currentTarget)
    },
  }
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current!
    const measure = () => setWidth(el.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

// ── Reading the data ─────────────────────────────────────────────────

const weight = (i: Initiative) => i.relevance ?? 3
const byRelevance = (a: Initiative, b: Initiative) => weight(b) - weight(a) || a.title.localeCompare(b.title)
const yearOf = (iso: string) => Number(iso.slice(0, 4))
/** The day an Initiative counts as launched: when it was first named. */
const launchedOn = (i: Initiative) => i.firstNamedOn ?? i.startedOn
const sum = (list: Initiative[]) => list.reduce((n, i) => n + weight(i), 0)

/** Per year, from the first Administration on record to today: what was launched and what was delivered. */
function activity(section: Section) {
  const out = []
  for (let year = yearOf(section.administrations[0].termStart); year <= yearOf(section.today); year++) {
    const launched = section.initiatives.filter((i) => launchedOn(i) && yearOf(launchedOn(i)!) === year)
    const delivered = section.initiatives.filter((i) => i.status === 'delivered' && i.endedOn && yearOf(i.endedOn) === year)
    out.push({ year, launched, delivered, up: sum(launched), down: sum(delivered) })
  }
  return out
}

/** The Administration in office in the middle of a year. */
const termAt = (section: Section, year: number) =>
  section.administrations.findIndex((a) => a.termStart <= `${year}-07-01` && (a.termEnd === null || `${year}-07-01` < a.termEnd))

// ── Widget frame ─────────────────────────────────────────────────────

function Widget({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-0.5">
        <h4 className="text-sm font-semibold">{title}</h4>
        {note && <div className="flex flex-wrap items-center gap-x-4 text-xs text-muted-foreground">{note}</div>}
      </div>
      {children}
    </div>
  )
}

/** The mayors under a time axis that runs from `from` to `to`, in years. */
function Mayors({ section, from, to }: { section: Section; from: number; to: number }) {
  const pct = (year: number) => ((Math.min(to, Math.max(from, year)) - from) / (to - from)) * 100
  return (
    <div className="relative h-5 text-xs leading-5 text-muted-foreground">
      {section.administrations.map((a) => {
        const left = pct(toYear(a.termStart))
        const right = pct(a.termEnd ? toYear(a.termEnd) : toYear(section.today))
        return (
          <span key={a.termStart} className="absolute top-0 truncate border-l border-foreground/30 pl-1" style={{ left: `${left}%`, width: `${right - left}%` }}>
            {a.label}
          </span>
        )
      })}
    </div>
  )
}

// ── Launched and delivered, by year ──────────────────────────────────

const UP = 72
const DOWN = 56

function YearColumn({ section, y, px }: { section: Section; y: ReturnType<typeof activity>[number]; px: number }) {
  const term = termAt(section, y.year)
  const pop = usePop(() => (
    <div className="space-y-1.5">
      <div className="font-semibold">
        {y.year}
        {term >= 0 && <span className="font-normal text-muted-foreground"> · {section.administrations[term].label}</span>}
      </div>
      <Facts facts={[['Launched', y.launched.length], ['Delivered', y.delivered.length]]} />
      {[...y.launched].sort(byRelevance).slice(0, 3).map((i) => (
        <div key={i.slug} className="truncate text-muted-foreground">
          {i.title}
        </div>
      ))}
    </div>
  ))
  return (
    <a href="#" {...pop} aria-label={String(y.year)} className={cn('group flex min-w-0 flex-1 flex-col px-px sm:px-0.5', term % 2 === 0 && 'bg-muted/50')}>
      <span className="flex items-end" style={{ height: UP }}>
        <span className="w-full rounded-t-sm bg-foreground/80 group-hover:bg-foreground" style={{ height: y.up * px }} />
      </span>
      <span className="h-px bg-border" />
      <span className="flex items-start" style={{ height: DOWN }}>
        <span className="w-full rounded-b-sm bg-emerald-600 group-hover:bg-emerald-500" style={{ height: y.down * px }} />
      </span>
    </a>
  )
}

/** One column per year: what was launched goes up, what was delivered goes down, each Initiative counted by its relevance. */
export function YearColumns({ section, ahead = 0 }: { section: Section; ahead?: number }) {
  const years = activity(section)
  const last = years[years.length - 1].year
  const future = Array.from({ length: ahead }, (_, n) => last + 1 + n)
  const px = Math.min(UP / Math.max(1, ...years.map((y) => y.up)), DOWN / Math.max(1, ...years.map((y) => y.down)))
  return (
    <Widget
      title="Launched and delivered, year by year"
      note={
        <>
          <span>
            <span className="mr-1.5 inline-block h-2 w-2 rounded-sm bg-foreground/80" />
            launched
          </span>
          <span>
            <span className="mr-1.5 inline-block h-2 w-2 rounded-sm bg-emerald-600" />
            delivered
          </span>
          <span>the bigger the project, the more it counts</span>
        </>
      }
    >
      <div className="flex">
        {years.map((y) => (
          <YearColumn key={y.year} section={section} y={y} px={px} />
        ))}
        {future.map((year) => (
          <span key={year} className="flex-1" />
        ))}
      </div>
      <div className="flex h-5 text-xs leading-5 text-muted-foreground">
        {[...years.map((y) => y.year), ...future].map((year) => (
          <span key={year} className="relative min-w-0 flex-1">
            {year % 5 === 0 && <span className="absolute left-1/2 -translate-x-1/2 tabular-nums">{year}</span>}
          </span>
        ))}
      </div>
      <Mayors section={section} from={years[0].year} to={last + 1 + ahead} />
    </Widget>
  )
}

// ── Milestone dots ───────────────────────────────────────────────────

type Kind = 'delivered' | 'promised' | 'overdue' | 'dropped'

/** The most relevant Initiatives with a day to stand on: when they ended, or when they are promised. */
function milestones(section: Section, from: number, to: number, count: number) {
  return section.initiatives
    .flatMap((i) => {
      const on = isOpen(i) ? i.targetOn : i.status === 'delivered' || i.status === 'dropped' ? i.endedOn : null
      if (!on || toYear(on) < from || toYear(on) > to) return []
      const kind: Kind = i.status === 'delivered' ? 'delivered' : i.status === 'dropped' ? 'dropped' : on < section.today ? 'overdue' : 'promised'
      return [{ i, on, kind }]
    })
    .sort((a, b) => byRelevance(a.i, b.i))
    .slice(0, count)
}

const LABEL = 18
/** The width of a character in the page's monospaced face at 12px. */
const CH = 7.25

const dotSize = (i: Initiative) => Math.min(20, Math.max(8, 8 + (weight(i) - 4) * 2))

function Dot({
  section,
  m,
  x,
  y,
  onHover,
  dim,
  plain,
}: {
  section: Section
  m: { i: Initiative; kind: Kind }
  x: number | string
  y: number | string
  onHover?: (over: boolean) => void
  /** Faded, while another dot is pointed at. */
  dim?: boolean
  /** Colored by how it stands, not by its root Category. */
  plain?: boolean
}) {
  const base = usePop(() => <InitiativePopover i={m.i} section={section} />)
  const pop = {
    ...base,
    onMouseEnter: (e: MouseEvent) => (base.onMouseEnter(e), onHover?.(true)),
    onMouseLeave: () => (base.onMouseLeave(), onHover?.(false)),
    onFocus: (e: { currentTarget: Element }) => (base.onFocus(e), onHover?.(true)),
    onBlur: () => (base.onBlur(), onHover?.(false)),
  }
  const size = dotSize(m.i) * (plain ? 0.75 : 1)
  return (
    <a
      href="#"
      {...pop}
      aria-label={m.i.title}
      className={cn('absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full outline-offset-2 transition-[left,top] duration-500 hover:z-10 hover:brightness-125', dim && 'opacity-25')}
      style={{ ...tint(m.i.root), left: x, top: y, width: size, height: size }}
    >
      {m.kind === 'delivered' && <span className={cn('h-full w-full rounded-full ring-2 ring-background', plain ? 'bg-emerald-600' : TINT_BG)} />}
      {m.kind === 'promised' && (
        <span
          className={cn('h-full w-full rounded-full border-2 bg-background', plain && 'border-foreground/55')}
          style={plain ? undefined : { borderColor: 'color-mix(in oklab, var(--root) 85%, black)' }}
        />
      )}
      {m.kind === 'overdue' && <span className="h-full w-full rounded-full border-2 border-dashed border-amber-500 bg-amber-100 ring-2 ring-background dark:bg-amber-950" />}
      {m.kind === 'dropped' && <span className="text-base font-semibold leading-none text-muted-foreground">×</span>}
    </a>
  )
}

const DOT_KEY = (
  <>
    <span>
      <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-muted-foreground" />
      delivered
    </span>
    <span>
      <span className="mr-1.5 inline-block h-2 w-2 rounded-full border-[1.5px] border-muted-foreground" />
      promised
    </span>
    <span>
      <span className="mr-1.5 inline-block h-2 w-2 rounded-full border-[1.5px] border-dashed border-amber-500" />
      overdue
    </span>
    <span>× dropped</span>
  </>
)

/**
 * The biggest Initiatives as dots on one line, each on the day it was
 * delivered or dropped, or is promised for. The few biggest carry their name.
 * With `heat`, the line is a strip of years shaded by that year's activity,
 * and the mayors run underneath.
 */
export function MilestoneDots({
  section,
  title,
  back,
  ahead = 4,
  count = 14,
  named = 6,
  rows = 3,
  heat,
}: {
  section: Section
  title: string
  /** How many years before today the line starts; from the first Administration when left out. */
  back?: number
  ahead?: number
  count?: number
  named?: number
  rows?: number
  heat?: boolean
}) {
  const [ref, width] = useWidth()
  const now = toYear(section.today)
  const from = back ? Math.floor(now - back) : yearOf(section.administrations[0].termStart)
  const to = Math.ceil(now) + ahead
  const x = (year: number) => ((year - from) / (to - from)) * width
  const list = milestones(section, from, to, count)
  const narrow = width < 520
  const axis = rows * LABEL + 22

  // Names: the biggest first, each centered on its dot in the row nearest the line that has room.
  const taken: Array<Array<[number, number]>> = Array.from({ length: rows }, () => [])
  const labels = list.slice(0, narrow ? Math.min(3, named) : named).flatMap((m) => {
    const text = short(m.i.title, narrow ? 20 : 28)
    const w = text.length * CH
    const at = x(toYear(m.on))
    const left = Math.min(Math.max(0, at - w / 2), width - w)
    for (let row = rows - 1; row >= 0; row--) {
      if (taken[row].every(([a, b]) => left > b + 10 || left + w < a - 10)) {
        taken[row].push([left, left + w])
        return [{ m, text, left, at, row }]
      }
    }
    return []
  })

  const step = to - from > 14 ? 5 : narrow ? 2 : 1
  const years: number[] = []
  for (let y = Math.ceil(from / step) * step; y <= to; y += step) years.push(y)
  const cells = heat ? activity(section) : []
  const peak = Math.max(1, ...cells.map((c) => c.up + c.down))

  return (
    <Widget title={title} note={DOT_KEY}>
      <div ref={ref} className="relative text-xs leading-4" style={{ height: axis + 34 }}>
        {width > 0 && (
          <>
            {/* What is still to come sits on a lighter ground. */}
            <div aria-hidden className="absolute bottom-5 top-0 bg-muted/40" style={{ left: x(now), right: 0 }} />
            {heat ? (
              cells.map((c) => (
                <span
                  key={c.year}
                  aria-hidden
                  className="absolute h-4 -translate-y-1/2 bg-foreground"
                  style={{ left: x(c.year), width: Math.max(1, x(c.year + 1) - x(c.year) - 1), top: axis, opacity: 0.04 + 0.5 * ((c.up + c.down) / peak) }}
                />
              ))
            ) : (
              <div aria-hidden className="absolute inset-x-0 h-px bg-foreground/30" style={{ top: axis }} />
            )}
            {years.map((y) =>
              Math.abs(x(y) - x(now)) < 44 || x(y) < 14 || x(y) > width - 14 ? null : (
                <span key={y} className="absolute -translate-x-1/2 tabular-nums text-muted-foreground" style={{ left: x(y), top: axis + 16 }}>
                  {y}
                </span>
              )
            )}
            <div aria-hidden className="absolute top-0 w-px bg-foreground/70" style={{ left: x(now), height: axis + 14 }} />
            <span className="absolute -translate-x-1/2 font-semibold" style={{ left: x(now), top: axis + 16 }}>
              Today
            </span>
            {labels.map(({ m, text, left, at, row }) => (
              <div key={m.i.slug} aria-hidden>
                <span className="absolute w-px bg-foreground/25" style={{ left: at, top: (row + 1) * LABEL, height: axis - (row + 1) * LABEL }} />
                <span className="absolute whitespace-nowrap bg-background/80 px-0.5" style={{ left, top: row * LABEL }}>
                  {text}
                </span>
              </div>
            ))}
            {/* Small dots last, so a big one never hides them. */}
            {[...list].reverse().map((m) => (
              <Dot key={m.i.slug} section={section} m={m} x={x(toYear(m.on))} y={axis} />
            ))}
          </>
        )}
      </div>
      {heat && <Mayors section={section} from={from} to={to} />}
    </Widget>
  )
}

// ── Milestones with a second direction ───────────────────────────────

const FIELD = 132
const ROW = 30

/**
 * The milestone dots without names, spread upward: by relevance (each on a
 * stem, the bigger the taller) or in a row per root Category. Names on hover.
 */
export function MilestoneField({ section, by, count = 30 }: { section: Section; by: 'relevance' | 'category'; count?: number }) {
  const [ref, width] = useWidth()
  const now = toYear(section.today)
  const from = Math.floor(now - 5)
  const to = Math.ceil(now) + 4
  const x = (year: number) => ((year - from) / (to - from)) * width
  const list = milestones(section, from, to, count)

  // Rows: the four root Categories with most dots, then the rest together.
  const tally = new Map<string, number>()
  for (const m of list) tally.set(m.i.root, (tally.get(m.i.root) ?? 0) + 1)
  const top = [...tally].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([key]) => key)
  const rows = [...top.map((key) => sentence(section.roots.find((r) => r.key === key)!.title)), ...(tally.size > 4 ? ['Other areas'] : [])]
  const rowOf = (m: (typeof list)[number]) => (top.includes(m.i.root) ? top.indexOf(m.i.root) : 4)

  const lo = Math.min(...list.map((m) => weight(m.i)))
  const hi = Math.max(...list.map((m) => weight(m.i)))
  const height = by === 'relevance' ? FIELD : rows.length * ROW
  const y = (m: (typeof list)[number]) =>
    by === 'relevance' ? FIELD - 8 - ((weight(m.i) - lo) / Math.max(1, hi - lo)) * (FIELD - 22) : rowOf(m) * ROW + 22

  const years: number[] = []
  for (let year = from + 1; year < to; year += width < 420 ? 2 : 1) years.push(year)

  return (
    <Widget title="The big ones: landed, and owed next" note={<>{DOT_KEY}{by === 'relevance' && <span>the taller, the bigger</span>}</>}>
      <div ref={ref} className="relative text-xs leading-4" style={{ height: height + 20 }}>
        {width > 0 && (
          <>
            <div aria-hidden className="absolute top-0 bg-muted/40" style={{ left: x(now), right: 0, height }} />
            {by === 'relevance' ? (
              <>
                <div aria-hidden className="absolute inset-x-0 h-px bg-foreground/30" style={{ top: height }} />
                {list.map((m) => (
                  <span key={m.i.slug} aria-hidden className="absolute w-px bg-foreground/20" style={{ left: x(toYear(m.on)), top: y(m), height: height - y(m) }} />
                ))}
              </>
            ) : (
              rows.map((row, r) => (
                <div key={row} aria-hidden>
                  <span className="absolute left-0 text-[11px] text-muted-foreground" style={{ top: r * ROW }}>
                    {row}
                  </span>
                  <span className="absolute inset-x-0 h-px bg-foreground/15" style={{ top: r * ROW + 22 }} />
                </div>
              ))
            )}
            <div aria-hidden className="absolute top-0 w-px bg-foreground/70" style={{ left: x(now), height: height + 4 }} />
            {years.map((year) =>
              Math.abs(x(year) - x(now)) < 44 ? null : (
                <span key={year} className="absolute -translate-x-1/2 tabular-nums text-muted-foreground" style={{ left: x(year), top: height + 4 }}>
                  {year}
                </span>
              )
            )}
            <span className="absolute -translate-x-1/2 font-semibold" style={{ left: x(now), top: height + 4 }}>
              Today
            </span>
            {[...list].reverse().map((m) => (
              <Dot key={m.i.slug} section={section} m={m} x={x(toYear(m.on))} y={y(m)} />
            ))}
          </>
        )}
      </div>
    </Widget>
  )
}

/**
 * The milestone dots in a row per Administration, newest first, every row as
 * wide as one term: a dot sits where in the term it landed. What is still
 * promised gets a row of its own on top, the next five years. Size is relevance.
 */
export function MilestoneTerms({ section, perRow = 9 }: { section: Section; perRow?: number }) {
  const now = toYear(section.today)
  const first = yearOf(section.administrations[0].termStart)
  const all = milestones(section, first, now + 5, Infinity)
  const span = Math.max(5, ...section.administrations.map((a) => (a.termEnd ? toYear(a.termEnd) : now) - toYear(a.termStart)))
  const pct = (years: number) => `${Math.min(100, Math.max(0, (years / span) * 100))}%`
  const rows = [
    { key: 'next', label: 'Still owed', years: 'next 5y', start: now, list: all.filter((m) => m.kind === 'promised') },
    ...section.administrations
      .map((a) => ({
        key: a.termStart,
        label: a.label,
        years: `${a.termStart.slice(0, 4)}–${a.termEnd ? a.termEnd.slice(2, 4) : ''}`,
        start: toYear(a.termStart),
        list: all.filter((m) => m.kind !== 'promised' && m.on >= a.termStart && (a.termEnd === null || m.on < a.termEnd)),
      }))
      .reverse(),
  ]
  const ticks = Array.from({ length: Math.floor(span) }, (_, n) => n)
  return (
    <Widget title="The big ones, mayor by mayor" note={<>{DOT_KEY}<span>the bigger the dot, the bigger the project</span></>}>
      <div className="text-xs leading-4">
        {rows.map((row, r) => (
          <div key={row.key} className="flex items-center gap-3">
            <span className="w-36 shrink-0 truncate">
              <span className={cn(r === 0 && 'text-muted-foreground')}>{row.label}</span>{' '}
              <span className="text-[11px] tabular-nums text-muted-foreground">{row.years}</span>
            </span>
            <span className={cn('relative h-[26px] min-w-0 flex-1', r === 0 && 'bg-muted/40')}>
              {ticks.map((n) => (
                <span key={n} aria-hidden className="absolute inset-y-0 w-px bg-foreground/10" style={{ left: pct(n) }} />
              ))}
              <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-foreground/15" />
              {row.list.slice(0, perRow).reverse().map((m) => (
                <Dot key={m.i.slug} section={section} m={m} x={pct(toYear(m.on) - row.start)} y="50%" />
              ))}
            </span>
          </div>
        ))}
        <div className="flex gap-3 pt-1 text-muted-foreground">
          <span className="w-36 shrink-0" />
          <span className="relative h-4 min-w-0 flex-1">
            {ticks.map((n) => (
              <span key={n} className="absolute tabular-nums" style={{ left: `calc(${pct(n)} + 4px)` }}>
                {n === 0 ? 'year 1' : n + 1}
              </span>
            ))}
          </span>
        </div>
      </div>
    </Widget>
  )
}

// ── Every big project on one line of time ────────────────────────────

/** How many years after this one the full-width diagrams run. */
export const AHEAD = 5
const SWARM = 120
/** A lane's height, and how many root Categories get one before the rest share the last. */
const LANE = 20
const LANES = 8
const HEAD = 18

/**
 * The most relevant Initiatives as dots over the whole record, the mayors
 * side by side as bands. A dot sits where the project started, or with the
 * switch on Final where it ended or is promised to. Dots that would overlap
 * step aside, up or down. Pointing at one draws its whole life as a line.
 */
export function ProjectSwarm({ section, count = 40, lanes: byArea }: { section: Section; count?: number; lanes?: boolean }) {
  const [ref, width] = useWidth()
  const [mode, setMode] = useState<'initial' | 'final'>('initial')
  const [hovered, setHovered] = useState<string | null>(null)
  const now = toYear(section.today)
  const from = yearOf(section.administrations[0].termStart)
  const to = yearOf(section.today) + 1 + AHEAD
  const xOf = (year: number) => ((Math.min(to, Math.max(from, year)) - from) / (to - from)) * width
  const x = (iso: string) => xOf(toYear(iso))

  const list = section.initiatives.filter((i) => i.startedOn).sort(byRelevance).slice(0, count)

  // Lanes: the root Categories that weigh most among the dots, then the rest together.
  const tally = new Map<string, number>()
  for (const i of list) tally.set(i.root, (tally.get(i.root) ?? 0) + weight(i))
  const top = byArea ? [...tally].sort((a, b) => b[1] - a[1]).slice(0, LANES).map(([key]) => key) : []
  const lanes = byArea ? [...top.map((key) => sentence(section.roots.find((r) => r.key === key)!.title)), ...(tally.size > LANES ? ['Other areas'] : [])] : []
  const plot = byArea ? lanes.length * LANE : SWARM
  const mid = HEAD + plot / 2
  /** The line an Initiative's dot sits on. */
  const lineOf = (i: Initiative) => (byArea ? HEAD + (top.includes(i.root) ? top.indexOf(i.root) : LANES) * LANE + LANE / 2 : mid)
  const finalOf = (i: Initiative) => i.endedOn ?? i.targetOn ?? section.today
  const at = (i: Initiative) => (mode === 'initial' ? i.startedOn! : finalOf(i))
  const kindOf = (i: Initiative): Kind =>
    i.status === 'delivered' ? 'delivered' : i.status === 'dropped' ? 'dropped' : isLate(i, section.today) ? 'overdue' : 'promised'

  // The biggest take the middle; each next one the nearest free place above or below. In lanes every dot stays on its line.
  const offsets = byArea ? [0] : [0, ...Array.from({ length: 16 }, (_, n) => [-(n + 1) * 8, (n + 1) * 8]).flat()].filter((o) => Math.abs(o) <= SWARM / 2 - 10)
  const placed: Array<{ x: number; y: number; r: number }> = []
  const where = new Map<string, { x: number; y: number }>()
  for (const i of [...list].sort((a, b) => dotSize(b) - dotSize(a))) {
    const cx = x(at(i))
    const r = dotSize(i) / 2
    const line = lineOf(i)
    const cy = line + (offsets.find((o) => placed.every((p) => Math.hypot(p.x - cx, p.y - line - o) >= p.r + r + 2)) ?? 0)
    placed.push({ x: cx, y: cy, r })
    where.set(i.slug, { x: cx, y: cy })
  }

  const h = list.find((i) => i.slug === hovered)
  const years: number[] = []
  for (let year = Math.ceil(from / 5) * 5; year < to; year += 5) years.push(year)

  const life = (i: Initiative) => {
    const y = where.get(i.slug)!.y
    const start = x(i.startedOn!)
    const end = x(i.endedOn ?? section.today)
    const due = i.targetOn ? x(i.targetOn) : null
    const named = i.firstNamedOn && i.firstNamedOn < i.startedOn! ? x(i.firstNamedOn) : null
    const label = 'absolute -translate-x-1/2 whitespace-nowrap rounded bg-background/90 px-1 text-[11px] tabular-nums'
    return (
      <div aria-hidden className="pointer-events-none absolute inset-0" style={tint(i.root)}>
        {named !== null && <span className="absolute border-t border-dashed border-foreground/50" style={{ left: named, width: start - named, top: y }} />}
        <span className={cn('absolute h-0.5 -translate-y-1/2', byArea ? 'bg-foreground/70' : TINT_BG)} style={{ left: start, width: Math.max(0, end - start), top: y }} />
        {!i.endedOn && due !== null && due > end && (
          <span className={cn('absolute h-0.5 -translate-y-1/2 opacity-35', byArea ? 'bg-foreground/70' : TINT_BG)} style={{ left: end, width: due - end, top: y }} />
        )}
        <span className="absolute h-3 w-px -translate-y-1/2 bg-foreground" style={{ left: start, top: y }} />
        <span className="absolute h-3 w-px -translate-y-1/2 bg-foreground" style={{ left: end, top: y }} />
        {due !== null && <span className="absolute h-3 w-0.5 -translate-y-1/2 bg-amber-500" style={{ left: due, top: y }} />}
        <span className={label} style={{ left: start, top: byArea ? 0 : HEAD + 2 }}>
          started {i.startedOn!.slice(0, 4)}
        </span>
        {end - start > 70 && (
          <span className={label} style={{ left: end, top: byArea ? 0 : HEAD + 2 }}>
            {i.status === 'delivered' ? `delivered ${i.endedOn!.slice(0, 4)}` : i.status === 'dropped' ? `dropped ${i.endedOn!.slice(0, 4)}` : 'today'}
          </span>
        )}
        {due !== null && (!byArea || (Math.abs(due - start) > 96 && Math.abs(due - end) > 96)) && (
          <span className={cn(label, 'text-amber-600')} style={{ left: due, top: byArea ? 0 : HEAD + 17 }}>
            promised {i.targetOn!.slice(0, 4)}
          </span>
        )}
      </div>
    )
  }

  return (
    <Widget
      title={mode === 'initial' ? 'The big ones, where they started' : 'The big ones, where they ended or are due'}
      note={
        <>
          <span className="flex overflow-hidden rounded border text-foreground">
            {(['initial', 'final'] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)} className={cn('px-2 py-0.5', m === mode ? 'bg-foreground text-background' : 'hover:bg-muted')}>
                {sentence(m)}
              </button>
            ))}
          </span>
          <span>
            <span className={cn('mr-1.5 inline-block h-2 w-2 rounded-full', byArea ? 'bg-emerald-600' : 'bg-muted-foreground')} />
            delivered
          </span>
          <span>
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full border-[1.5px] border-muted-foreground" />
            under way
          </span>
          <span>
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full border-[1.5px] border-dashed border-amber-500" />
            overdue
          </span>
          <span>× dropped</span>
        </>
      }
    >
      <div ref={ref} className="relative text-xs leading-4" style={{ height: HEAD + plot + 20 }}>
        {width > 0 && (
          <>
            {section.administrations.map((a, n) => {
              const left = x(a.termStart)
              const right = a.termEnd ? x(a.termEnd) : xOf(now)
              return (
                <div key={a.termStart} className={cn('absolute top-0 border-l border-foreground/20', n % 2 === 0 && 'bg-muted/50')} style={{ left, width: right - left, height: HEAD + plot }}>
                  <span className="block truncate pl-1 text-muted-foreground">{a.label}</span>
                </div>
              )
            })}
            {byArea ? (
              lanes.map((lane, n) => (
                <div key={lane} aria-hidden>
                  <span className="absolute inset-x-0 h-px bg-foreground/15" style={{ top: HEAD + n * LANE + LANE / 2 }} />
                  <span className="absolute left-1 rounded bg-background/80 px-0.5 text-[11px] leading-3 text-muted-foreground" style={{ top: HEAD + n * LANE + LANE / 2 - 6 }}>
                    {lane}
                  </span>
                </div>
              ))
            ) : (
              <div aria-hidden className="absolute inset-x-0 h-px bg-foreground/15" style={{ top: mid }} />
            )}
            <div aria-hidden className="absolute inset-x-0 h-px bg-border" style={{ top: HEAD + plot }} />
            <div aria-hidden className="absolute top-0 w-px bg-foreground/70" style={{ left: xOf(now), height: HEAD + plot + 4 }} />
            {years.map((year) =>
              Math.abs(xOf(year) - xOf(now)) < 44 ? null : (
                <span key={year} className="absolute -translate-x-1/2 tabular-nums text-muted-foreground" style={{ left: xOf(year + 0.5), top: HEAD + plot + 4 }}>
                  {year}
                </span>
              )
            )}
            <span className="absolute -translate-x-1/2 font-semibold" style={{ left: xOf(now), top: HEAD + plot + 4 }}>
              Today
            </span>
            {h && life(h)}
            {list.map((i) => (
              <Dot
                key={i.slug}
                section={section}
                m={{ i, kind: kindOf(i) }}
                x={where.get(i.slug)!.x}
                y={where.get(i.slug)!.y}
                onHover={(over) => setHovered(over ? i.slug : null)}
                dim={!!h && h !== i}
                plain={byArea}
              />
            ))}
          </>
        )}
      </div>
    </Widget>
  )
}

/** Two widgets side by side on a wide screen, stacked otherwise. */
export const Pair = ({ children }: { children: ReactNode }) => <div className="grid gap-x-12 gap-y-6 lg:grid-cols-2">{children}</div>

// ── The record of each Administration ────────────────────────────────

const STRIPES = 'repeating-linear-gradient(135deg, hsl(var(--muted-foreground) / 0.5) 0 2px, transparent 2px 4px)'

function TermRow({ section, index, max }: { section: Section; index: number; max: number }) {
  const a = section.administrations[index]
  const mine = section.initiatives.filter((i) => i.administration === index)
  const delivered = mine.filter((i) => i.status === 'delivered').length
  const dropped = mine.filter((i) => i.status === 'dropped').length
  const late = mine.filter((i) => isOpen(i) && isLate(i, section.today)).length
  const open = mine.length - delivered - dropped - late
  const record = recordOf(section, index)
  const pop = usePop(() => (
    <div className="space-y-1.5">
      <div className="font-semibold">
        {a.label} · {a.termStart.slice(0, 4)}–{a.termEnd ? a.termEnd.slice(0, 4) : 'today'}
      </div>
      <Facts
        facts={[
          ['Launched', mine.length],
          ['Of those, delivered', delivered],
          ['Still open, on time', open],
          ['Still open, late', late],
          ['Dropped', dropped],
          ['Delivered in the term', `${record.delivered}${record.inherited ? `, ${record.inherited} inherited` : ''}`],
        ]}
      />
    </div>
  ))
  return (
    <a href="#" {...pop} className="group grid grid-cols-[7.5rem_1fr] items-center gap-x-3 rounded py-1 text-sm sm:grid-cols-[11rem_1fr]">
      <span className="truncate">
        {a.label}{' '}
        <span className="text-xs tabular-nums text-muted-foreground">
          {a.termStart.slice(0, 4)}–{a.termEnd ? a.termEnd.slice(2, 4) : ''}
        </span>
      </span>
      <span className="flex items-center gap-2">
        <span className="flex h-3 gap-px" style={{ width: `${(mine.length / max) * 85}%` }}>
          {delivered > 0 && <span className="rounded-sm bg-foreground/85 group-hover:bg-foreground" style={{ flexGrow: delivered, flexBasis: 0 }} />}
          {open > 0 && <span className="rounded-sm bg-foreground/25" style={{ flexGrow: open, flexBasis: 0 }} />}
          {late > 0 && <span className="rounded-sm bg-amber-500" style={{ flexGrow: late, flexBasis: 0 }} />}
          {dropped > 0 && <span className="rounded-sm" style={{ flexGrow: dropped, flexBasis: 0, backgroundImage: STRIPES }} />}
        </span>
        <span className="text-xs tabular-nums text-muted-foreground">{mine.length}</span>
      </span>
    </a>
  )
}

/** One row per term, newest first: what became of the Initiatives it launched. */
export function AdministrationRecord({ section }: { section: Section }) {
  const terms = section.administrations.map((_, index) => index).filter((index) => section.initiatives.some((i) => i.administration === index))
  const max = Math.max(1, ...terms.map((index) => section.initiatives.filter((i) => i.administration === index).length))
  return (
    <Widget
      title="What became of each mayor's projects"
      note={
        <>
          <span>
            <span className="mr-1.5 inline-block h-2 w-2 rounded-sm bg-foreground/85" />
            delivered
          </span>
          <span>
            <span className="mr-1.5 inline-block h-2 w-2 rounded-sm bg-foreground/25" />
            open
          </span>
          <span>
            <span className="mr-1.5 inline-block h-2 w-2 rounded-sm bg-amber-500" />
            late
          </span>
          <span>
            <span className="mr-1.5 inline-block h-2 w-2 rounded-sm" style={{ backgroundImage: STRIPES }} />
            dropped
          </span>
        </>
      }
    >
      <div>
        {terms.reverse().map((index) => (
          <TermRow key={index} section={section} index={index} max={max} />
        ))}
      </div>
    </Widget>
  )
}

// ── Where the effort goes ────────────────────────────────────────────

/** One bar: the root Categories by the weight of their Initiatives, the four biggest named. */
export function EffortBar({ section }: { section: Section }) {
  const total = sum(section.initiatives)
  const roots = section.roots
    .map((root) => ({ ...root, share: sum(section.initiatives.filter((i) => i.root === root.key)) / total }))
    .filter((root) => root.share > 0)
    .sort((a, b) => b.share - a.share)
  const top = roots.slice(0, 4)
  const rest = roots.slice(4).reduce((n, root) => n + root.share, 0)
  const pct = (share: number) => `${Math.round(share * 100)}%`
  return (
    <Widget title="Where the effort goes">
      <div className="flex h-3 gap-px">
        {top.map((root) => (
          <span key={root.key} className={cn('rounded-sm', TINT_BG)} style={{ ...tint(root.key), flexGrow: root.share, flexBasis: 0 }} />
        ))}
        {rest > 0 && <span className="rounded-sm bg-muted-foreground/30" style={{ flexGrow: rest, flexBasis: 0 }} />}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {top.map((root) => (
          <a key={root.key} href="#" onClick={(e) => e.preventDefault()} className="group whitespace-nowrap" style={tint(root.key)}>
            <span aria-hidden className={cn('mr-1.5 inline-block h-2 w-2 rounded-full', TINT_BG)} />
            <span className="font-semibold tabular-nums">{pct(root.share)}</span> <span className="group-hover:underline">{sentence(root.title)}</span>
          </a>
        ))}
        {rest > 0 && (
          <span className="whitespace-nowrap text-muted-foreground">
            <span className="tabular-nums">{pct(rest)}</span> {roots.length - 4} other areas
          </span>
        )}
      </div>
    </Widget>
  )
}

// ── The shell: numbers on top, short lists below ─────────────────────

function Number_({ value, label, note, warn }: { value: ReactNode; label: string; note?: ReactNode; warn?: boolean }) {
  return (
    <a href="#" onClick={(e) => e.preventDefault()} className="group block rounded">
      <div className="text-3xl font-semibold tabular-nums leading-9 tracking-tight">{value}</div>
      <div className="text-sm group-hover:underline">{label}</div>
      {note && <div className={cn('text-xs', warn ? 'text-amber-600' : 'text-muted-foreground')}>{note}</div>}
    </a>
  )
}

function Numbers({ section, thin }: { section: Section; thin?: boolean }) {
  const current = section.administrations.length - 1
  const record = recordOf(section, current)
  const open = section.initiatives.filter(isOpen)
  const late = open.filter((i) => isLate(i, section.today)).length
  const due = section.initiatives.filter((i) => i.targetOn && i.targetOn <= section.today && i.status !== 'dropped')
  const kept = due.filter((i) => i.status === 'delivered' && i.endedOn && i.endedOn <= i.targetOn!).length
  const committed = open.reduce((n, i) => n + (i.plannedCost ?? 0), 0)
  if (thin) {
    const figure = (value: ReactNode, label: string, note?: ReactNode) => (
      <a href="#" onClick={(e) => e.preventDefault()} className="group whitespace-nowrap">
        <span className="text-lg font-semibold tabular-nums leading-6">{value}</span> <span className="group-hover:underline">{label}</span>
        {note}
      </a>
    )
    return (
      <div className="flex flex-wrap items-baseline gap-x-8 gap-y-1 text-sm">
        {figure(open.length, 'open now', late > 0 && <span className="text-amber-600">, {late} late</span>)}
        {figure(record.delivered, `delivered since ${section.administrations[current].termStart.slice(0, 4)}`)}
        {figure(due.length ? `${Math.round((kept / due.length) * 100)}%` : '–', 'on time')}
        {figure(committed ? money(committed) : '–', 'committed')}
      </div>
    )
  }
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-4">
      <Number_ value={open.length} label="open now" note={late > 0 && `${late} past their promised date`} warn />
      <Number_
        value={record.delivered}
        label={`delivered since ${section.administrations[current].termStart.slice(0, 4)}`}
        note={record.inherited > 0 && `${record.inherited} started by an earlier mayor`}
      />
      <Number_ value={due.length ? `${Math.round((kept / due.length) * 100)}%` : '–'} label="delivered on time" note={`of the ${due.length} due so far`} />
      <Number_ value={committed ? money(committed) : '–'} label="committed" note="planned cost of the open ones" />
    </div>
  )
}

function Item({ section, i, date }: { section: Section; i: Initiative; date: string | null }) {
  const pop = usePop(() => <InitiativePopover i={i} section={section} />)
  return (
    <a href="#" {...pop} className="group flex items-baseline gap-2 py-0.5 text-sm" style={tint(i.root)}>
      <span aria-hidden className={cn('h-2 w-2 shrink-0 self-center rounded-full', TINT_BG)} />
      <span className="min-w-0 flex-1 truncate group-hover:underline">{i.title}</span>
      {date && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{day(date)}</span>}
    </a>
  )
}

function List({ section, title, items, date, warn }: { section: Section; title: string; items: Initiative[]; date: (i: Initiative) => string | null; warn?: boolean }) {
  if (items.length === 0) return null
  return (
    <div className="min-w-0">
      <h4 className="mb-1.5 flex items-baseline gap-2 text-sm font-semibold">
        <span className={cn(warn && 'text-amber-600')}>{title}</span>
        <span className="font-normal tabular-nums text-muted-foreground">{items.length}</span>
      </h4>
      {items.slice(0, 4).map((i) => (
        <Item key={i.slug} section={section} i={i} date={date(i)} />
      ))}
      {items.length > 4 && (
        <a href="#" onClick={(e) => e.preventDefault()} className="mt-1 inline-block text-xs text-link hover:underline">
          {items.length - 4} more
        </a>
      )}
    </div>
  )
}

function Lists({ section }: { section: Section }) {
  const open = section.initiatives.filter(isOpen)
  const late = open.filter((i) => isLate(i, section.today)).sort(byRelevance)
  const coming = open.filter((i) => i.targetOn && i.targetOn >= section.today).sort((a, b) => a.targetOn!.localeCompare(b.targetOn!))
  const done = section.initiatives.filter((i) => i.status === 'delivered' && i.endedOn).sort((a, b) => b.endedOn!.localeCompare(a.endedOn!))
  return (
    <div className="grid gap-x-10 gap-y-6 md:grid-cols-3">
      <List section={section} title="Late" items={late} date={(i) => i.targetOn} warn />
      <List section={section} title="Coming up" items={coming} date={(i) => i.targetOn} />
      <List section={section} title="Just delivered" items={done} date={(i) => i.endedOn} />
    </div>
  )
}

/** The whole section: only the widgets in the middle change between variants. */
export function OverviewSection({ section, dense, children }: { section: Section; dense?: boolean; children: ReactNode }) {
  return (
    <RuledSubsection
      title={
        <>
          Projects<span className="ml-[0.6ch] font-normal tabular-nums text-muted-foreground">{section.initiatives.length}</span>
        </>
      }
      action={
        <a href="#" onClick={(e) => e.preventDefault()} className="shrink-0 text-sm text-link hover:underline">
          View all
        </a>
      }
    >
      {section.initiatives.length === 0 ? (
        <p className="text-sm text-muted-foreground">Pint has not recorded any project of this administration yet.</p>
      ) : (
        <PopArea>
          <div className={dense ? 'space-y-6' : 'space-y-9'}>
            <Numbers section={section} thin={dense} />
            {children}
            <Lists section={section} />
          </div>
        </PopArea>
      )}
    </RuledSubsection>
  )
}
