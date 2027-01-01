'use client'

// An Entity's Initiatives on one line of time, on its overview: the last 20
// years on soft fields of color, one per Administration. Every root Category
// has a lane, the heaviest on top, where its Initiatives pile up as dots. A
// dot sits on the day its Initiative started or, for want of it, was first
// named or ended (faded, or with a stop); with the switch on the end, on the
// day it ended or is due. Its size is the Initiative's relevance. Pointing at
// a dot draws the Initiative's whole life on the floor of the lane.
// The dots are laid out in pixels, so they appear once the width is known.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/utils'
import type { DeliverySlip, DeliveryStanding } from '@/lib/domain/initiative-delivery'
import { pack, type Placed, type Sizes } from './pack'
import { slipFacts } from './slip'

export type InitiativesTimelineProps = {
  /** ISO date. */
  today: string
  /** The Entity's Administrations, oldest first, each with the name of who led it. */
  terms: Array<{ key: string; leader: string | null; start: string; end: string | null }>
  /** Each with one of the four days at least. */
  items: Array<{
    key: string
    title: string
    href: string
    tagline: string | null
    root: { key: string; title: string } | null
    /** 1–4; null when not judged yet. */
    relevance: number | null
    standing: DeliveryStanding
    /** False while it is announced or planned. */
    begun: boolean
    firstNamedOn: string | null
    startedOn: string | null
    targetOn: string | null
    endedOn: string | null
    /** The first deadline known and how many times it moved. */
    slip: DeliverySlip
    /** The days of its Changes, oldest first. */
    steps: string[]
  }>
}

type Item = InitiativesTimelineProps['items'][number]
type Mode = 'start' | 'end'
/** What the day a dot sits on is. */
type Basis = 'start' | 'named' | 'end' | 'target'

/** How many years back the line goes, and how many past this one. */
const BACK = 20
const AHEAD = 4
const SIZES: Record<'desktop' | 'phone', Sizes> = { desktop: [5, 7, 12, 18], phone: [3, 5, 9, 13] }
/** The mayors above the lanes, the years below. */
const HEAD = 52
const FOOT = 24
/** A lane's name, and the least room left for dots under it. */
const CAPTION = 18
const FLOOR = 16
/** Under a lane's floor, the years of the life drawn on it; the tooltip comes after. */
const LIFE = 24

/**
 * A field of color per mayor, kept when re-elected (only a little deeper).
 * Hues no dot uses, and no party's color. Thin enough for light and dark.
 */
const HUES = [300, 15, 240, 195]
const field = (hue: number, again: boolean) => `oklch(0.68 0.13 ${hue} / ${again ? 0.17 : 0.1})`
/** Over how many years one field melts into the next. */
const MELT = 0.5

const toYear = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return y + (m - 1) / 12 + (d - 1) / 365
}
const yearOf = (iso: string) => iso.slice(0, 4)
/** An Initiative nobody judged yet counts as one of level 2. */
const weight = (item: Item) => item.relevance ?? 2

/** The day an Initiative is placed on, and what that day is; null when it has none in this mode. */
function dayOf(p: Item, mode: Mode): { on: string; basis: Basis } | null {
  if (mode === 'start') {
    if (p.startedOn) return { on: p.startedOn, basis: 'start' }
    if (p.firstNamedOn) return { on: p.firstNamedOn, basis: 'named' }
  }
  if (p.endedOn) return { on: p.endedOn, basis: 'end' }
  if (p.targetOn) return { on: p.targetOn, basis: 'target' }
  return null
}

const STANDING = {
  delivered: 'timelineStandingDelivered',
  under_way: 'timelineStandingUnderWay',
  overdue: 'timelineStandingOverdue',
  planned: 'timelineStandingPlanned',
  dropped: 'timelineStandingDropped',
  unknown: 'timelineStandingUnknown',
} as const satisfies Record<DeliveryStanding, string>
const INK: Record<DeliveryStanding, string> = {
  delivered: 'border-emerald-700 bg-emerald-700 dark:border-emerald-500 dark:bg-emerald-500',
  under_way: 'border-slate-600 bg-slate-600 dark:border-slate-300 dark:bg-slate-300',
  overdue: 'border-amber-500 bg-amber-500',
  planned: 'border-slate-500 bg-background dark:border-slate-400',
  dropped: 'border-transparent',
  unknown: 'border-slate-400 bg-slate-400',
}

/** One Initiative's mark, `size` pixels wide. */
function Mark({ item, basis, size, className }: { item: Pick<Item, 'standing' | 'begun'>; basis: Basis; size: number; className?: string }) {
  const { standing, begun } = item
  // The day is not its start, though it has begun: the place is only a hint.
  const faded = begun && basis === 'named'
  if (standing === 'dropped') {
    return (
      <svg viewBox="0 0 10 10" width={size} height={size} className={cn('block text-slate-500', faded && 'opacity-60', className)}>
        <path d="M1.5 1.5 8.5 8.5M8.5 1.5 1.5 8.5" stroke="currentColor" strokeWidth={size > 8 ? 1.8 : 2.4} />
      </svg>
    )
  }
  return (
    <span
      className={cn('block', INK[standing], !begun && 'bg-background', faded && 'opacity-45', className)}
      style={{
        width: size,
        height: size,
        borderWidth: size > 8 ? 2 : 1,
        borderRadius: '50%',
      }}
    />
  )
}

/** Placed by its end, for want of a start: a dot with a stop on its right. */
function Stop({ size }: { size: number }) {
  return <span className="absolute -right-px top-1/2 w-0.5 -translate-y-1/2 bg-foreground" style={{ height: size + 3 }} />
}

export function InitiativesTimeline({ today, terms: administrations, items }: InitiativesTimelineProps) {
  const t = useTranslations('initiatives')
  const [mode, setMode] = useState<Mode>('start')
  const plot = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!plot.current) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(plot.current)
    return () => observer.disconnect()
  }, [])
  if (items.length === 0) return null

  const thisYear = Number(today.slice(0, 4))
  const from = thisYear - BACK
  const to = thisYear + 1 + AHEAD
  const share = (year: number) => (Math.min(to, Math.max(from, year)) - from) / (to - from)
  const at = (iso: string) => share(toYear(iso)) * width
  const now = at(today)
  const phone = width < 560

  // A day before the line begins is left out, not pushed to its edge.
  const inView = (item: Item) => {
    const day = dayOf(item, mode)
    return day !== null && toYear(day.on) >= from
  }

  // The lanes come from every item, so they keep their order in both modes.
  const byRoot = new Map<string, Item[]>()
  for (const item of items) byRoot.set(item.root?.key ?? '', [...(byRoot.get(item.root?.key ?? '') ?? []), item])
  const lanes = [...byRoot]
    .map(([key, all]) => ({ key, all, weight: all.reduce((n, item) => n + weight(item), 0) }))
    .sort((a, b) => b.weight - a.weight)

  // The Administrations as one gradient, each melting into the next; what is ahead has no color yet.
  const visible = administrations.filter((a) => share(toYear(a.end ?? today)) > share(toYear(a.start)))
  const leaders = [...new Set(visible.map((a) => a.leader))]
  const terms = visible.map((a, n) => ({
    ...a,
    left: share(toYear(a.start)),
    right: share(toYear(a.end ?? today)),
    color: field(HUES[leaders.indexOf(a.leader) % HUES.length], n > 0 && visible[n - 1].leader === a.leader),
  }))
  const melt = MELT / 2 / (to - from)
  const percent = (n: number) => `${(n * 100).toFixed(2)}%`
  const fields = `linear-gradient(to right, ${[
    ...terms.flatMap((m, n) => [
      `${m.color} ${percent(n === 0 ? m.left : m.left + melt)}`,
      `${m.color} ${percent(n === terms.length - 1 ? m.right : m.right - melt)}`,
    ]),
    `transparent ${percent(share(toYear(today)) + melt * 2)}`,
  ].join(', ')})`

  const years = Array.from({ length: to - from }, (_, n) => from + n)

  return (
    <section>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 md:flex-nowrap">
        <Legend mode={mode} />
        <span className="flex shrink-0 overflow-hidden rounded border text-xs">
          {(['start', 'end'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={m === mode}
              onClick={() => setMode(m)}
              className={cn('px-2.5 py-1', m === mode ? 'bg-foreground text-background' : 'hover:bg-muted')}
            >
              {t(m === 'start' ? 'timelineStart' : 'timelineEnd')}
            </button>
          ))}
        </span>
      </div>
      <div ref={plot} className="relative mt-4 text-xs leading-4" style={{ paddingTop: HEAD, paddingBottom: FOOT }}>
        <div aria-hidden className="absolute inset-x-0 top-0 rounded-lg" style={{ bottom: FOOT, background: fields }} />
        {width > 0 && (
          <>
            {/* A line for every year, just visible. */}
            <div aria-hidden>
              {years.slice(1).map((year) => (
                <span key={year} className="absolute w-px bg-foreground/[0.06]" style={{ left: share(year) * width, top: HEAD, bottom: FOOT }} />
              ))}
              {years
                .filter((year) => !phone || year % 5 === 0)
                .map((year) => (
                  <span
                    key={year}
                    className={cn(
                      'absolute bottom-0 -translate-x-1/2 tabular-nums',
                      year === thisYear ? 'font-semibold' : 'text-muted-foreground'
                    )}
                    style={{ left: share(year + 0.5) * width }}
                  >
                    {year}
                  </span>
                ))}
            </div>

            {terms.map((term) => (
              <div
                key={term.key}
                className="absolute top-2 overflow-hidden pl-2"
                style={{ left: term.left * width, width: (term.right - term.left) * width }}
              >
                <div className={cn('truncate font-semibold', phone ? 'text-xs' : 'text-base leading-5')}>
                  {phone ? term.leader?.split(' ').at(-1) : term.leader}
                </div>
                <div className="truncate tabular-nums text-muted-foreground">
                  {term.end ? `${yearOf(term.start)}–${term.end.slice(2, 4)}` : t('timelineSince', { year: yearOf(term.start) })}
                </div>
              </div>
            ))}

            {/* Today: a soft line, fading at both ends. */}
            <div
              aria-hidden
              className="absolute w-0.5 -translate-x-1/2 bg-gradient-to-b from-transparent via-foreground/35 to-transparent"
              style={{ left: now, top: HEAD - 20, bottom: FOOT }}
            />
            <span className="absolute top-2 pl-2 text-muted-foreground" style={{ left: now }}>
              {t('timelineToday')}
            </span>
          </>
        )}

        {lanes.map(({ key, all }) => (
          <Lane
            key={key}
            title={all[0].root?.title ?? t('timelineOtherAreas')}
            items={all.filter(inView)}
            today={today}
            mode={mode}
            width={width}
            at={at}
            drift={Math.max(6, Math.round((width / (to - from)) * 0.25))}
            sizes={phone ? SIZES.phone : SIZES.desktop}
          />
        ))}
      </div>
    </section>
  )
}

function Legend({ mode }: { mode: Mode }) {
  const t = useTranslations('initiatives')
  const entry = (label: string, standing: DeliveryStanding, basis: Basis = 'start') => (
    <span className="flex items-center gap-1.5">
      <span className="relative" aria-hidden>
        <Mark item={{ standing, begun: standing !== 'planned' }} basis={basis} size={9} />
        {basis === 'end' && <Stop size={9} />}
      </span>
      {label}
    </span>
  )
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {entry(t('timelineStandingDelivered'), 'delivered')}
      {entry(t('timelineStandingUnderWay'), 'under_way')}
      {entry(t('timelineStandingOverdue'), 'overdue')}
      {entry(t('timelineStandingPlanned'), 'planned')}
      {entry(t('timelineStandingDropped'), 'dropped')}
      {mode === 'start' && (
        <>
          {entry(t('timelineLegendNamed'), 'under_way', 'named')}
          {entry(t('timelineLegendEnd'), 'delivered', 'end')}
        </>
      )}
      <span>{t('timelineLegendSize')}</span>
    </div>
  )
}

type LaneProps = {
  today: string
  title: string
  items: Item[]
  mode: Mode
  width: number
  at: (iso: string) => number
  drift: number
  sizes: Sizes
}

function Lane({ today, title, items, mode, width, at, drift, sizes }: LaneProps) {
  const lane = useRef<HTMLDivElement>(null)
  const [pointed, setPointed] = useState<Placed<Item> | null>(null)
  // Whether a click now opens the Initiative: a first tap only shows it.
  const armed = useRef(true)
  const { placed, height: heap } = useMemo(
    () =>
      width > 0
        ? pack(
            items.map((item) => ({ item, x: at(dayOf(item, mode)!.on), r: sizes[weight(item) - 1] / 2 })),
            width,
            drift,
            at(today)
          )
        : { placed: [], height: 0 },
    // The rest is new at every render but changes only with these (the loader keys the timeline by Entity).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, width, today]
  )
  // A finger never leaves: a tap anywhere else closes what the last one showed.
  useEffect(() => {
    if (!pointed) return
    const away = (e: PointerEvent) => !lane.current?.contains(e.target as Node) && setPointed(null)
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [pointed])
  // The heaps are on the right and the name on the left, so they share the height.
  const height = Math.max(CAPTION + FLOOR, heap + 8)

  // The small dots are too small to hit: the nearest one answers.
  const point = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - box.left
    const y = e.clientY - box.top
    let near: Placed<Item> | null = null
    let least = 14
    for (const dot of placed) {
      const away = Math.hypot(dot.x - x, height - dot.y - y) - dot.r
      if (away < least) [near, least] = [dot, away]
    }
    setPointed(near)
    return near
  }

  return (
    <div
      ref={lane}
      className={cn('relative touch-pan-y border-b border-foreground/[0.08]', pointed && 'cursor-pointer')}
      // One more than the height, for the border.
      style={{ height: height + 1 }}
      onPointerMove={point}
      onPointerDown={(e) => {
        const before = pointed?.item
        const near = point(e)
        armed.current = e.pointerType === 'mouse' || (!!near && near.item === before)
      }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setPointed(null)}
      // The pointer moves no focus here: a dot losing it would close what is shown, just before the click.
      onMouseDown={(e) => e.preventDefault()}
      onClickCapture={(e) => {
        // From the keyboard, or from the line below: always opens.
        if (e.detail === 0) return
        if (!armed.current) {
          e.preventDefault()
          e.stopPropagation()
        } else if (pointed && !(e.target as Element).closest('a')) {
          lane.current!.querySelector<HTMLAnchorElement>(`a[data-key="${pointed.item.key}"]`)!.click()
        }
      }}
    >
      {/* Before the dots, so it lies under them. */}
      <span className="pointer-events-none absolute left-2 top-1 text-muted-foreground">{title}</span>
      {pointed && <Life today={today} item={pointed.item} mode={mode} dot={{ x: pointed.x, y: height - pointed.y + pointed.r }} floor={height} width={width} at={at} />}
      {placed.map((dot) => {
        const { item, x, y, r } = dot
        const { basis } = dayOf(item, mode)!
        return (
          <Link
            key={item.key}
            data-key={item.key}
            href={item.href}
            // Hundreds of them: none is fetched ahead, and Tab stops only at the major ones.
            prefetch={false}
            tabIndex={weight(item) >= 3 ? undefined : -1}
            aria-label={item.title}
            onFocus={() => setPointed(dot)}
            onBlur={() => setPointed(null)}
            className={cn(
              'absolute rounded-full transition-[left,top,opacity] duration-500 motion-reduce:transition-none',
              pointed?.item === item && 'z-10 outline outline-2 outline-offset-1 outline-foreground',
              pointed && pointed.item !== item && 'opacity-25'
            )}
            style={{ left: x - r, top: height - y - r }}
          >
            <Mark item={item} basis={basis} size={r * 2} />
            {mode === 'start' && (basis === 'end' || basis === 'target') && <Stop size={r * 2} />}
          </Link>
        )
      })}
      {pointed && <Tip item={pointed.item} x={pointed.x} top={height + LIFE} width={width} />}
    </div>
  )
}

type LifeProps = {
  today: string
  item: Item
  mode: Mode
  /** The bottom of its dot. */
  dot: { x: number; y: number }
  floor: number
  width: number
  at: (iso: string) => number
}

/**
 * An Initiative's whole life on the floor of its lane, under the heap: dashed while
 * it is only talked about (or its start is unknown), solid while it is under
 * way, amber past its deadline, faint up to a deadline ahead. Small notches are
 * its steps. A thread ties the dot, which may have moved aside, to its day.
 */
function Life({ today, item: p, mode, dot, floor, width, at }: LifeProps) {
  const t = useTranslations('initiatives')
  const now = at(today)
  const open = !p.endedOn
  const end = p.endedOn ? at(p.endedOn) : now
  const target = p.targetOn ? at(p.targetOn) : null
  const late = p.standing === 'overdue' && target !== null
  const passed = p.steps

  const lines: Array<{ a: number; b: number; look: string }> = []
  // The earliest day known: a step can come before the day it was first named, or stand in for it.
  const first = [p.firstNamedOn, passed[0]].filter((on) => !!on).sort()[0]
  const until = p.startedOn ? at(p.startedOn) : end
  if (first && at(first) < until) lines.push({ a: at(first), b: until, look: 'border-t-2 border-dashed border-foreground/60' })
  if (p.startedOn) lines.push({ a: at(p.startedOn), b: end, look: 'border-t-[3px] border-foreground/80' })
  if (late) lines.push({ a: Math.max(target, p.startedOn ? at(p.startedOn) : 0), b: now, look: 'border-t-[3px] border-amber-500' })
  if (open && target !== null && target > now) lines.push({ a: now, b: target, look: 'border-t-[3px] border-foreground/25' })

  // What its days are, the ones to name first at the top: a name with no room is left to the tooltip.
  const days = [
    p.startedOn && { on: p.startedOn, text: 'timelineStartedIn' as const },
    p.endedOn && { on: p.endedOn, text: p.standing === 'dropped' ? ('timelineDroppedIn' as const) : ('timelineEndedIn' as const) },
    open && p.targetOn && { on: p.targetOn, text: 'timelineDueIn' as const, due: true },
    p.firstNamedOn && { on: p.firstNamedOn, text: 'timelineNamedIn' as const },
  ].filter((day) => !!day)
  const names: Array<{ text: string; left: number; wide: number; due?: boolean }> = []
  for (const day of days) {
    const text = t(day.text, { year: yearOf(day.on) })
    const wide = text.length * 6.7 + 10
    const left = Math.max(0, Math.min(width - wide, at(day.on) - wide / 2))
    if (names.every((n) => left > n.left + n.wide + 2 || left + wide + 2 < n.left)) names.push({ text, left, wide, due: day.due })
  }

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-10">
      <svg className="absolute inset-0 h-full w-full overflow-visible text-foreground/50">
        <line x1={dot.x} y1={dot.y} x2={at(dayOf(p, mode)!.on)} y2={floor} stroke="currentColor" />
      </svg>
      {lines.map(({ a, b, look }) => (
        <span key={look} className={cn('absolute -translate-y-1/2', look)} style={{ left: a, width: Math.max(0, b - a), top: floor }} />
      ))}
      {passed
        .filter((on) => at(on) > 0)
        .map((on, n) => (
          <span key={n} className="absolute h-2 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-foreground" style={{ left: at(on), top: floor }} />
        ))}
      {days.map((day) => (
        <span
          key={day.text}
          className={cn('absolute h-3.5 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full', day.due ? 'bg-amber-500' : 'bg-foreground')}
          style={{ left: at(day.on), top: floor }}
        />
      ))}
      {names.map(({ text, left, wide, due }) => (
        <span
          key={text}
          className={cn('absolute rounded bg-background text-center text-[11px] leading-4 tabular-nums', due && 'font-semibold')}
          style={{ left, width: wide, top: floor + 6 }}
        >
          {text}
        </span>
      ))}
    </div>
  )
}

function Tip({ item: p, x, top, width }: { item: Item; x: number; top: number; width: number }) {
  const t = useTranslations('initiatives')
  const format = useFormatter()
  const month = (iso: string) => format.dateTime(new Date(iso), { year: 'numeric', month: 'long', timeZone: 'UTC' })
  const dates = [
    p.firstNamedOn && t('timelineNamedOn', { date: month(p.firstNamedOn) }),
    p.startedOn && t('timelineStartedOn', { date: month(p.startedOn) }),
    p.endedOn && t(p.standing === 'dropped' ? 'timelineDroppedOn' : 'timelineEndedOn', { date: month(p.endedOn) }),
    !p.endedOn && p.targetOn && t('timelineDueOn', { date: month(p.targetOn) }),
    slipFacts(t, p.slip, p.targetOn, month).join(', '),
    p.begun && !p.startedOn && t('timelineStartUnknown'),
    p.steps.length > 0 && t('timelineSteps', { count: p.steps.length, from: month(p.steps[0]), to: month(p.steps.at(-1)!) }),
  ].filter((line): line is string => !!line)
  const wide = Math.min(288, width)
  return (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-20 space-y-1.5 rounded-md border bg-background p-3 shadow-lg"
      style={{ width: wide, left: Math.max(0, Math.min(x - 16, width - wide)), top }}
    >
      <div className="text-sm font-semibold leading-5">{p.title}</div>
      {p.tagline && <p className="text-muted-foreground">{p.tagline}</p>}
      <div className="flex items-center gap-1.5">
        <span aria-hidden>
          <Mark item={p} basis="start" size={9} />
        </span>
        {t(!p.begun && p.standing === 'overdue' ? 'timelineOverduePlanned' : STANDING[p.standing])}
      </div>
      <div className="text-muted-foreground">
        {dates.map((line) => (
          <div key={line}>{line}</div>
        ))}
      </div>
    </div>
  )
}
