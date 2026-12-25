// What every timeline variant shares: the section around the timeline (status
// strip, numbers, the two closing lines, the Category legend) and the
// timeline's own frame (time scale, Administration terms, today, the popover).
// A variant only decides which bars to draw and where.
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { RuledSubsection } from '@/components/custom-ui/ruled-section'
import { palette, NEUTRAL } from '@/lib/icons/vocabulary.mjs'
import { cn } from '@/lib/cn'
import { toYear, type Initiative, type Section, type Status } from './data'

// ── Words ────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<Status, string> = {
  announced: 'Announced',
  planned: 'Planned',
  in_progress: 'In progress',
  delivered: 'Delivered',
  dropped: 'Dropped',
}
const STATUSES = Object.keys(STATUS_LABEL) as Status[]

export const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()

export const money = (n: number) =>
  n >= 1e9 ? `€${(n / 1e9).toFixed(1)}bn` : n >= 1e6 ? `€${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}m` : `€${Math.round(n / 1e3)}k`

export const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })

// ── Judging ──────────────────────────────────────────────────────────

/** Where its bar starts: null keeps it off the timeline. */
export const startOf = (i: Initiative) => i.startedOn
export const isOpen = (i: Initiative) => i.status === 'announced' || i.status === 'planned' || i.status === 'in_progress'
/** Past its promised date and still open, or delivered after it. */
export const isLate = (i: Initiative, today: string) =>
  !!i.targetOn && ((isOpen(i) && i.targetOn < today) || (i.status === 'delivered' && !!i.endedOn && i.endedOn > i.targetOn))
const isOver = (i: Initiative) => i.plannedCost != null && i.actualCost != null && i.actualCost > i.plannedCost

/** The Initiatives drawn by name: the most relevant of those on the timeline. */
export function featured(section: Section, n = 10) {
  return section.initiatives
    .filter((i) => startOf(i))
    .sort((a, b) => (b.relevance ?? 0) - (a.relevance ?? 0) || (b.plannedCost ?? 0) - (a.plannedCost ?? 0) || a.title.localeCompare(b.title))
    .slice(0, n)
}

// ── Color ────────────────────────────────────────────────────────────

/** A root Category's color, darkened on the light ground and lightened on the dark one. */
export const TINT_TEXT = 'text-[color-mix(in_oklab,var(--root)_75%,black)] dark:text-[color-mix(in_oklab,var(--root)_50%,white)]'
export const TINT_BG = 'bg-[color-mix(in_oklab,var(--root)_92%,black)] dark:bg-[color-mix(in_oklab,var(--root)_62%,white)]'
export const tint = (root: string | null) =>
  ({ '--root': (root && palette[root as keyof typeof palette]) || NEUTRAL }) as CSSProperties

// ── The time scale ───────────────────────────────────────────────────

export type Scale = {
  /** The first and last year drawn. */
  from: number
  to: number
  now: number
  /** The plot's width in px; 0 until measured. */
  width: number
  /** A date's distance from the left edge, in px, kept inside the plot. */
  x: (iso: string) => number
  /** The width of a label set in the timeline's 12px type. */
  measure: (text: string) => number
}

type Show = (anchor: Element, content: ReactNode) => void
const TimelineContext = createContext<{ scale: Scale; section: Section; show: Show; hide: () => void } | null>(null)
export const useTimeline = () => useContext(TimelineContext)!

/** Rows of spans that never overlap: each goes in the first row free at its left edge. Returns each one's row. */
export function pack<T>(items: T[], span: (item: T) => [number, number], gap = 12) {
  const ends: number[] = []
  const rows = new Map<T, number>()
  for (const item of [...items].sort((a, b) => span(a)[0] - span(b)[0])) {
    const [left, right] = span(item)
    let row = ends.findIndex((end) => end + gap <= left)
    if (row < 0) row = ends.push(0) - 1
    ends[row] = right
    rows.set(item, row)
  }
  return { rows, count: ends.length }
}

/** How many Initiatives were open in each quarter up to today: [year, count]. */
export function openPerQuarter(initiatives: Initiative[], scale: Scale) {
  const spans = initiatives.filter(startOf).map((i) => [toYear(startOf(i)!), i.endedOn ? toYear(i.endedOn) : Infinity])
  const out: Array<[number, number]> = []
  for (let t = scale.from; t <= scale.now; t += 0.25) out.push([t, spans.filter(([a, b]) => a <= t && t < b).length])
  return out
}

/** The quiet shape behind the bars: open efforts through time, as steps. */
export function Aggregate({ initiatives, max, className, style }: { initiatives: Initiative[]; max?: number; className?: string; style?: CSSProperties }) {
  const { scale } = useTimeline()
  const steps = openPerQuarter(initiatives, scale)
  const top = max ?? Math.max(1, ...steps.map(([, n]) => n))
  const px = (t: number) => ((t - scale.from) / (scale.to - scale.from)) * 100
  const d = steps.map(([t, n]) => `L${px(t)} ${100 - (n / top) * 100} L${px(Math.min(t + 0.25, scale.now))} ${100 - (n / top) * 100}`).join(' ')
  return (
    <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className={cn('absolute inset-x-0 bottom-0 h-full w-full', className)} style={style}>
      <path d={`M${px(scale.from)} 100 ${d} L${px(scale.now)} 100 Z`} fill="currentColor" />
    </svg>
  )
}

// ── The timeline's frame ─────────────────────────────────────────────

const MIN_WIDTH = 860
/** The height of the line of term names above the plot, and of the years below it. */
const HEAD = 22
const FOOT = 20

/**
 * The frame every variant draws in: Administration terms as bands with their
 * mayor's name, the years, today. On a narrow screen it keeps its width and
 * scrolls sideways, starting on today. `plot` draws the bars once the width
 * is known, and says how tall they came out.
 */
export type Plot = { height: number; node: ReactNode }

export function Timeline({ section, plot: draw }: { section: Section; plot: (scale: Scale) => Plot }) {
  const outer = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const plot = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [pop, setPop] = useState<{ left: number; top: number; content: ReactNode } | null>(null)
  const canvas = useRef<CanvasRenderingContext2D | null>(null)

  const from = Math.floor(toYear(section.administrations[0].termStart))
  const now = toYear(section.today)
  const to = Math.ceil(now) + 5

  useLayoutEffect(() => {
    const el = plot.current!
    const measure = () => setWidth(el.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    // Start on today, a third of the screen left for what is coming.
    const s = scroller.current!
    s.scrollLeft = ((now - from) / (to - from)) * el.clientWidth - s.clientWidth * 0.66
    return () => observer.disconnect()
  }, [from, to, now])

  const clamp = (year: number) => Math.min(to, Math.max(from, year))
  const scale: Scale = {
    from,
    to,
    now,
    width,
    x: (iso) => ((clamp(toYear(iso)) - from) / (to - from)) * width,
    measure: (text) => {
      if (!canvas.current) {
        canvas.current = document.createElement('canvas').getContext('2d')!
        canvas.current.font = `12px ${getComputedStyle(plot.current!).fontFamily}`
      }
      return canvas.current.measureText(text).width
    },
  }
  const pct = (year: number) => `${((clamp(year) - from) / (to - from)) * 100}%`

  const show: Show = (anchor, content) => {
    const a = anchor.getBoundingClientRect()
    const o = outer.current!.getBoundingClientRect()
    setPop({ left: Math.min(Math.max(0, a.left - o.left), Math.max(0, o.width - POP_WIDTH)), top: a.bottom - o.top + 8, content })
  }
  const hide = () => setPop(null)

  const { height, node } = width > 0 ? draw(scale) : { height: 200, node: null }

  const years: number[] = []
  for (let y = Math.ceil(from / 5) * 5; y <= to; y += 5) years.push(y)

  return (
    <TimelineContext.Provider value={{ scale, section, show, hide }}>
      <div ref={outer} className="relative text-xs leading-4">
        <div ref={scroller} className="overflow-x-auto overflow-y-hidden" onScroll={hide}>
          <div ref={plot} className="relative" style={{ minWidth: MIN_WIDTH, height: HEAD + height + FOOT }}>
            {/* Terms: every other one shaded, its mayor on top. */}
            {section.administrations.map((a, i) => {
              const start = toYear(a.termStart)
              const end = a.termEnd ? toYear(a.termEnd) : now
              if (end < from) return null
              return (
                <div
                  key={a.termStart}
                  className={cn('absolute inset-y-0', i % 2 === 0 && 'bg-muted/50')}
                  style={{ left: pct(start), width: `calc(${pct(end)} - ${pct(start)})`, bottom: FOOT }}
                >
                  <TermName section={section} index={i} />
                </div>
              )
            })}
            {/* Years */}
            {years.map((y) => (
              <span key={y} className="absolute bottom-0 -translate-x-1/2 tabular-nums text-muted-foreground" style={{ left: pct(y) }}>
                {y}
              </span>
            ))}
            <div aria-hidden className="absolute inset-x-0 h-px bg-border" style={{ bottom: FOOT }} />
            {/* Today */}
            <div aria-hidden className="absolute top-0 w-px bg-foreground/70" style={{ left: pct(now), bottom: FOOT }} />
            <span className="absolute bottom-0 -translate-x-1/2 bg-background px-1 font-semibold" style={{ left: pct(now) }}>
              Today
            </span>
            {/* The plot */}
            <div className="absolute inset-x-0" style={{ top: HEAD, height }}>
              {node}
            </div>
          </div>
        </div>
        {pop && (
          <div
            role="tooltip"
            className="pointer-events-none absolute z-20 rounded-md border bg-background p-3 shadow-lg"
            style={{ left: pop.left, top: pop.top, width: POP_WIDTH }}
          >
            {pop.content}
          </div>
        )}
      </div>
    </TimelineContext.Provider>
  )
}

const POP_WIDTH = 300

/** Shows a popover on hover and focus; on a touch screen the first tap shows it and the second follows the link. */
function usePopover(content: () => ReactNode) {
  const { show, hide } = useTimeline()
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
      // The lab has no pages to go to.
      e.preventDefault()
      if (window.matchMedia('(hover: none)').matches && !shown.current) open(e.currentTarget)
    },
  }
}

// ── A term's name, and its record on hover ───────────────────────────

/** What an Administration did with the Entity's Initiatives during its term. */
export function recordOf(section: Section, index: number) {
  const a = section.administrations[index]
  const during = (on: string | null) => !!on && on >= a.termStart && (a.termEnd === null || on < a.termEnd)
  const delivered = section.initiatives.filter((i) => i.status === 'delivered' && during(i.endedOn))
  return {
    launched: section.initiatives.filter((i) => i.administration === index).length,
    delivered: delivered.length,
    inherited: delivered.filter((i) => i.administration !== index).length,
    dropped: section.initiatives.filter((i) => i.status === 'dropped' && during(i.endedOn)).length,
  }
}

function TermName({ section, index }: { section: Section; index: number }) {
  const a = section.administrations[index]
  const record = recordOf(section, index)
  const popover = usePopover(() => (
    <div className="space-y-1.5">
      <div className="font-semibold">
        {a.label} · {a.termStart.slice(0, 4)}–{a.termEnd ? a.termEnd.slice(0, 4) : 'today'}
      </div>
      <Facts
        facts={[
          ['Launched', record.launched],
          ['Delivered', `${record.delivered}${record.inherited ? `, ${record.inherited} inherited` : ''}`],
          ['Dropped', record.dropped],
        ]}
      />
    </div>
  ))
  return (
    <a href="#" {...popover} className="absolute left-1.5 top-1 truncate rounded text-muted-foreground hover:text-foreground" style={{ maxWidth: 'calc(100% - 8px)' }}>
      {a.label}
    </a>
  )
}

export function Facts({ facts }: { facts: Array<[string, ReactNode] | false | null | undefined | ''> }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
      {facts.map(
        (fact) =>
          fact && (
            <div key={fact[0]} className="contents">
              <dt className="text-muted-foreground">{fact[0]}</dt>
              <dd className="tabular-nums">{fact[1]}</dd>
            </div>
          )
      )}
    </dl>
  )
}

// ── A bar ────────────────────────────────────────────────────────────

const EFFECT: Record<string, string> = { creates: 'Creates', changes: 'Changes', ends: 'Ends' }

export function InitiativePopover({ i, section }: { i: Initiative; section: Section }) {
  const late = isLate(i, section.today)
  const root = section.roots.find((r) => r.key === i.root)
  return (
    <div className="space-y-1.5">
      <div className={cn('text-[11px]', TINT_TEXT)} style={tint(i.root)}>
        {root && sentence(root.title)}
      </div>
      <div className="text-sm font-semibold leading-5">{i.title}</div>
      {i.tagline && <p className="text-muted-foreground">{i.tagline}</p>}
      <Facts
        facts={[
          i.status && ['Status', <>{STATUS_LABEL[i.status]}{late && <span className="text-amber-600"> · late</span>}</>],
          i.startedOn && ['Started', day(i.startedOn)],
          i.targetOn && ['Promised', day(i.targetOn)],
          i.endedOn && [i.status === 'dropped' ? 'Dropped' : 'Delivered', day(i.endedOn)],
          i.plannedCost != null && [
            'Cost',
            <>
              {money(i.plannedCost)} planned
              {i.actualCost != null && <>, {money(i.actualCost)} {i.endedOn ? 'spent' : 'so far'}</>}
              {isOver(i) && <span className="text-amber-600"> · over</span>}
            </>,
          ],
          i.administration != null && ['Launched by', section.administrations[i.administration].label],
          ...i.targets.map((t): [string, ReactNode] => [EFFECT[t.effect], t.title]),
        ]}
      />
    </div>
  )
}

const STRIPES = 'repeating-linear-gradient(135deg, transparent 0 2px, hsl(var(--background)) 2px 4px)'

/**
 * One Initiative as a bar: solid from its start to its end, or to today while
 * open, then faint up to the promised date. The promised date is a tick; what
 * runs past it is striped. A delivered one ends in a dot, a dropped one in a
 * cross, greyed. `plain` draws the span alone, for bars too thin to carry marks.
 */
export function Bar({ i, top, height = 6, plain, children }: { i: Initiative; top: number; height?: number; plain?: boolean; children?: ReactNode }) {
  const { scale, section } = useTimeline()
  const popover = usePopover(() => <InitiativePopover i={i} section={section} />)
  const start = scale.x(startOf(i)!)
  const solidEnd = scale.x(i.endedOn ?? section.today)
  const target = i.targetOn ? scale.x(i.targetOn) : null
  const end = barEnd(i, scale, section.today)
  const dropped = i.status === 'dropped'
  const w = (px: number) => Math.max(0, px)
  return (
    <a
      href="#"
      {...popover}
      aria-label={i.title}
      className={cn('group absolute block rounded-sm outline-offset-2', dropped && 'opacity-45 grayscale')}
      // A taller target than the bar itself, so it is easy to point at.
      style={{ ...tint(i.root), left: start, width: end - start, top: top - (plain ? 1 : 5), height: height + (plain ? 2 : 10) }}
    >
      <span className="absolute inset-x-0" style={{ top: plain ? 1 : 5, height }}>
        <span className={cn('absolute inset-y-0 left-0 rounded-full group-hover:brightness-125', TINT_BG)} style={{ width: w(solidEnd - start) }} />
        {!i.endedOn && target !== null && target > solidEnd && (
          <span className={cn('absolute inset-y-0 rounded-r-full opacity-30', TINT_BG)} style={{ left: solidEnd - start, width: target - solidEnd }} />
        )}
        {!plain && target !== null && target < solidEnd && (
          <span aria-hidden className="absolute inset-y-0" style={{ left: target - start, width: solidEnd - target, backgroundImage: STRIPES }} />
        )}
        {!plain && target !== null && (
          <span aria-hidden className="absolute w-px bg-foreground" style={{ left: target - start, top: -3, bottom: -3 }} />
        )}
        {!plain && i.status === 'delivered' && (
          <span aria-hidden className={cn('absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-background', TINT_BG)} style={{ left: solidEnd - start }} />
        )}
        {!plain && dropped && (
          <span aria-hidden className="absolute top-1/2 -translate-y-1/2 pl-1 text-[13px] font-semibold leading-none text-foreground" style={{ left: solidEnd - start }}>
            ×
          </span>
        )}
      </span>
      {children}
    </a>
  )
}

/** Where an Initiative's bar ends, in px: its end, or while open the later of today and its promised date. */
export const barEnd = (i: Initiative, scale: Scale, today: string) =>
  Math.max(scale.x(i.endedOn ?? today), !i.endedOn && i.targetOn ? scale.x(i.targetOn) : 0, scale.x(startOf(i)!) + 2)

/**
 * The room a named bar takes, in px: [left, right, where its title starts].
 * The title starts with the bar, unless that would run it off the plot.
 */
export const namedSpan = (scale: Scale, today: string) => (i: Initiative): [number, number, number] => {
  const start = scale.x(startOf(i)!)
  const label = scale.measure(short(i.title))
  const titleLeft = Math.max(0, Math.min(start, scale.width - label))
  return [Math.min(start, titleLeft), Math.max(barEnd(i, scale, today), titleLeft + label), titleLeft]
}

/** How a named bar's title is set: at most this many characters. */
export const short = (title: string, max = 38) => (title.length > max ? `${title.slice(0, max - 1).trimEnd()}…` : title)

/** Reads how to tell the bars apart, in one line under the timeline. */
export function Key({ section, named }: { section: Section; named?: boolean }) {
  const sample = 'relative inline-block h-1.5 w-7 rounded-full bg-muted-foreground align-middle'
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
      <span>
        <span className={cn(sample, 'mr-2')}>
          <span className="absolute -right-1 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-muted-foreground" />
        </span>
        delivered
      </span>
      <span>
        <span className={cn(sample, 'mr-2')}>
          <span className="absolute -bottom-[3px] -top-[3px] left-3 w-px bg-foreground" />
          <span className="absolute inset-y-0 left-3 right-0" style={{ backgroundImage: STRIPES }} />
        </span>
        past the promised date
      </span>
      <span>
        <span className={cn(sample, 'mr-2 w-4 rounded-r-none')} />
        <span className={cn(sample, '-ml-2 mr-2 w-4 rounded-l-none opacity-30')} />
        still to come
      </span>
      {named && <span>Named: the {featured(section).length} most relevant</span>}
    </div>
  )
}

// ── The section around the timeline ──────────────────────────────────

const STATUS_MARK: Record<Status, string> = {
  announced: 'border border-dashed border-muted-foreground',
  planned: 'border border-muted-foreground',
  in_progress: 'bg-foreground/45',
  delivered: 'bg-foreground',
  dropped: 'bg-muted-foreground/30',
}

function Figure({ value, label, warn }: { value: ReactNode; label: string; warn?: boolean }) {
  return (
    <a href="#" onClick={(e) => e.preventDefault()} className="group whitespace-nowrap rounded">
      <span className={cn('text-lg font-semibold tabular-nums leading-6', warn && 'text-amber-600')}>{value}</span>{' '}
      <span className="text-muted-foreground group-hover:text-foreground">{label}</span>
    </a>
  )
}

/** How the Entity's Initiatives stand: a strip in proportion, then each status with its number, then lateness and money. */
function Standing({ section }: { section: Section }) {
  const count = (s: Status) => section.initiatives.filter((i) => i.status === s).length
  const known = section.initiatives.filter((i) => i.status).length
  const open = section.initiatives.filter(isOpen)
  const late = open.filter((i) => isLate(i, section.today)).length
  const committed = open.reduce((n, i) => n + (i.plannedCost ?? 0), 0)
  return (
    <div>
      <div className="flex h-2 gap-0.5">
        {STATUSES.filter(count).map((s) => (
          <span key={s} title={`${STATUS_LABEL[s]}: ${count(s)}`} className={cn('rounded-sm', STATUS_MARK[s])} style={{ flexGrow: count(s), flexBasis: 0 }} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
        {STATUSES.map((s) => (
          <span key={s} className="flex items-baseline gap-2">
            <span aria-hidden className={cn('h-2 w-2 shrink-0 self-center rounded-sm', STATUS_MARK[s])} />
            <Figure value={count(s)} label={STATUS_LABEL[s].toLowerCase()} />
          </span>
        ))}
        <span className="flex flex-wrap items-baseline gap-x-6 md:ml-auto">
          {late > 0 && <Figure value={late} label="late" warn />}
          {committed > 0 && <Figure value={money(committed)} label="committed" />}
        </span>
      </div>
      {known < section.initiatives.length && (
        <p className="mt-1 text-xs text-muted-foreground">
          {known} of {section.initiatives.length} with a known status
        </p>
      )}
    </div>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-5 gap-y-0.5">
      <span className="w-full text-muted-foreground md:w-60">{label}</span>
      {children}
    </div>
  )
}

const Stat = ({ value, label, warn }: { value: number; label: string; warn?: boolean }) => (
  <span className="whitespace-nowrap">
    <span className={cn('font-semibold tabular-nums', warn && value > 0 && 'text-amber-600')}>{value}</span>{' '}
    <span className="text-foreground/80">{label}</span>
  </span>
)

/** The Administration in office and what the open efforts will do to the Entity's services: one line each. */
function Conclusions({ section }: { section: Section }) {
  const current = section.administrations.length - 1
  const a = section.administrations[current]
  const record = recordOf(section, current)
  const open = section.initiatives.filter(isOpen)
  const late = open.filter((i) => isLate(i, section.today)).length
  const effects = (effect: string) => open.flatMap((i) => i.targets).filter((t) => t.effect === effect).length
  return (
    <div className="space-y-1.5 text-sm">
      <Line label={`${a.label}'s term, since ${a.termStart.slice(0, 4)}`}>
        <Stat value={record.launched} label="launched" />
        <Stat value={record.delivered} label={record.inherited ? `delivered, ${record.inherited} of them inherited` : 'delivered'} />
        <Stat value={record.dropped} label="dropped" />
        <Stat value={late} label="late" warn />
      </Line>
      <Line label="What the open ones will do">
        <Stat value={effects('creates')} label="new services" />
        <Stat value={effects('changes')} label="services changed" />
        <Stat value={effects('ends')} label="services ended" />
      </Line>
    </div>
  )
}

/** The root Categories with anything in them, biggest first, each a way into the list. */
function Legend({ section }: { section: Section }) {
  const roots = section.roots
    .map((root) => ({ ...root, count: section.initiatives.filter((i) => i.root === root.key).length }))
    .filter((root) => root.count > 0)
    .sort((a, b) => b.count - a.count)
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
      {roots.map((root) => (
        <a key={root.key} href="#" onClick={(e) => e.preventDefault()} className="group whitespace-nowrap rounded" style={tint(root.key)}>
          <span aria-hidden className={cn('mr-1.5 inline-block h-2 w-2 rounded-full', TINT_BG)} />
          <span className="group-hover:underline">{sentence(root.title)}</span>{' '}
          <span className="tabular-nums text-muted-foreground">{root.count}</span>
        </a>
      ))}
    </div>
  )
}

/** The whole section: only the timeline changes between variants. */
export function ProjectsSection({ section, children }: { section: Section; children: ReactNode }) {
  const empty = section.initiatives.length === 0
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
      {empty ? (
        <p className="text-sm text-muted-foreground">Pint has not recorded any project of this administration yet.</p>
      ) : (
        <div className="space-y-7">
          <Standing section={section} />
          {section.initiatives.some(startOf) && <div>{children}</div>}
          <Conclusions section={section} />
          <Legend section={section} />
        </div>
      )}
    </RuledSubsection>
  )
}
