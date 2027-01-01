export const idea =
  'The last 20 years on soft fields of color, one per Administration, under the name of its mayor. Category names lie beneath the dots, which get the whole width. Pointing at a dot draws its whole life along the floor of its row.'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { TODAY, mayors, steps, type Project } from './data'
import { pack, type Placed, type Sizes } from './pack'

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
const MONTH = new Intl.DateTimeFormat('it', { year: 'numeric', month: 'long', timeZone: 'UTC' })
const month = (iso: string) => MONTH.format(new Date(iso))

function dayOf(p: Project, mode: Mode): { on: string; basis: Basis } | null {
  if (mode === 'start') {
    if (p.startedOn) return { on: p.startedOn, basis: 'start' }
    if (p.firstNamedOn) return { on: p.firstNamedOn, basis: 'named' }
  }
  if (p.endedOn) return { on: p.endedOn, basis: 'end' }
  if (p.targetOn) return { on: p.targetOn, basis: 'target' }
  return null
}

const STANDING: Record<Project['standing'], string> = {
  delivered: 'completato',
  under_way: 'in corso',
  overdue: 'in ritardo',
  planned: 'non ancora iniziato',
  dropped: 'abbandonato',
  unknown: 'stato non noto',
}
const INK: Record<Project['standing'], string> = {
  delivered: 'border-emerald-700 bg-emerald-700 dark:border-emerald-500 dark:bg-emerald-500',
  under_way: 'border-slate-600 bg-slate-600 dark:border-slate-300 dark:bg-slate-300',
  overdue: 'border-amber-500 bg-amber-500',
  planned: 'border-slate-500 bg-background dark:border-slate-400',
  dropped: 'border-transparent',
  unknown: 'border-slate-400 bg-slate-400',
}

/** One project's mark, `size` pixels wide. */
function Mark({ project, basis, size, className }: { project: Pick<Project, 'standing' | 'begun'>; basis: Basis; size: number; className?: string }) {
  const { standing, begun } = project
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

export function SoftFields({ projects }: { projects: Project[] }) {
  const [mode, setMode] = useState<Mode>('start')
  const plot = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(plot.current!)
    return () => observer.disconnect()
  }, [])

  const thisYear = Number(TODAY.slice(0, 4))
  const from = thisYear - BACK
  const to = thisYear + 1 + AHEAD
  const share = (year: number) => (Math.min(to, Math.max(from, year)) - from) / (to - from)
  const at = (iso: string) => share(toYear(iso)) * width
  const now = at(TODAY)
  const phone = width < 560

  // A day before the line begins is left out, not pushed to its edge.
  const inView = (p: Project) => {
    const day = dayOf(p, mode)
    return day !== null && toYear(day.on) >= from
  }

  // The lanes come from every project, so they keep their order in both modes.
  const byRoot = new Map<string, Project[]>()
  for (const p of projects) byRoot.set(p.root.key, [...(byRoot.get(p.root.key) ?? []), p])
  const lanes = [...byRoot.values()]
    .map((all) => ({ root: all[0].root, all, weight: all.reduce((n, p) => n + p.relevance, 0) }))
    .sort((a, b) => b.weight - a.weight)

  // The Administrations as one gradient, each melting into the next; what is ahead has no color yet.
  const names = [...new Set(mayors.map((m) => m.mayor))]
  const terms = mayors
    .map((m, n) => ({
      ...m,
      left: share(toYear(m.start)),
      right: share(toYear(m.end ?? TODAY)),
      color: field(HUES[names.indexOf(m.mayor) % HUES.length], mayors[n - 1]?.mayor === m.mayor),
    }))
    .filter((m) => m.right > m.left)
  const melt = MELT / 2 / (to - from)
  const percent = (n: number) => `${(n * 100).toFixed(2)}%`
  const fields = `linear-gradient(to right, ${[
    ...terms.flatMap((m, n) => [
      `${m.color} ${percent(n === 0 ? m.left : m.left + melt)}`,
      `${m.color} ${percent(n === terms.length - 1 ? m.right : m.right - melt)}`,
    ]),
    `transparent ${percent(share(toYear(TODAY)) + melt * 2)}`,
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
              {m === 'start' ? 'Inizio' : 'Fine'}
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
                key={term.start}
                className="absolute top-2 overflow-hidden pl-2"
                style={{ left: term.left * width, width: (term.right - term.left) * width }}
              >
                <div className={cn('truncate font-semibold', phone ? 'text-xs' : 'text-base leading-5')}>
                  {phone ? term.mayor.split(' ').at(-1) : term.mayor}
                </div>
                <div className="truncate tabular-nums text-muted-foreground">
                  {term.end ? `${term.start.slice(0, 4)}–${term.end.slice(2, 4)}` : `dal ${term.start.slice(0, 4)}`}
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
              Oggi
            </span>
          </>
        )}

        {lanes.map(({ root, all }) => (
          <Lane
            key={root.key}
            title={root.titleIt}
            projects={all.filter(inView)}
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
  const entry = (label: string, standing: Project['standing'], basis: Basis = 'start') => (
    <span className="flex items-center gap-1.5">
      <span className="relative" aria-hidden>
        <Mark project={{ standing, begun: standing !== 'planned' }} basis={basis} size={9} />
        {basis === 'end' && <Stop size={9} />}
      </span>
      {label}
    </span>
  )
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {entry('completato', 'delivered')}
      {entry('in corso', 'under_way')}
      {entry('in ritardo', 'overdue')}
      {entry('non ancora iniziato', 'planned')}
      {entry('abbandonato', 'dropped')}
      {mode === 'start' && (
        <>
          {entry('inizio ignoto: posto quando se ne è parlato la prima volta', 'under_way', 'named')}
          {entry('inizio ignoto: posto alla fine', 'delivered', 'end')}
        </>
      )}
      <span>Più grande, più rilevante</span>
    </div>
  )
}

type LaneProps = {
  title: string
  projects: Project[]
  mode: Mode
  width: number
  at: (iso: string) => number
  drift: number
  sizes: Sizes
}

function Lane({ title, projects, mode, width, at, drift, sizes }: LaneProps) {
  const [pointed, setPointed] = useState<Placed<Project> | null>(null)
  const { placed, height: heap } =
    width > 0
      ? pack(
          projects.map((item) => ({ item, x: at(dayOf(item, mode)!.on), r: sizes[item.relevance - 1] / 2 })),
          width,
          drift,
          at(TODAY)
        )
      : { placed: [], height: 0 }
  // The heaps are on the right and the name on the left, so they share the height.
  const height = Math.max(CAPTION + FLOOR, heap + 8)

  // The small dots are too small to hit: the nearest one answers.
  const point = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - box.left
    const y = e.clientY - box.top
    let near: Placed<Project> | null = null
    let least = 14
    for (const dot of placed) {
      const away = Math.hypot(dot.x - x, height - dot.y - y) - dot.r
      if (away < least) [near, least] = [dot, away]
    }
    setPointed(near)
  }

  return (
    <div
      className="relative touch-pan-y border-b border-foreground/[0.08]"
      // One more than the height, for the border.
      style={{ height: height + 1 }}
      onPointerMove={point}
      onPointerDown={point}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setPointed(null)}
    >
      {/* Before the dots, so it lies under them. */}
      <span className="pointer-events-none absolute left-2 top-1 text-muted-foreground">{title}</span>
      {pointed && <Life project={pointed.item} mode={mode} dot={{ x: pointed.x, y: height - pointed.y + pointed.r }} floor={height} width={width} at={at} />}
      {placed.map((dot) => {
        const { item, x, y, r } = dot
        const { basis } = dayOf(item, mode)!
        return (
          <span
            key={item.key}
            // The major ones can be reached by keyboard; the others are in the full list.
            {...(item.relevance >= 3
              ? {
                  tabIndex: 0,
                  role: 'img',
                  'aria-label': item.title,
                  onFocus: () => setPointed(dot),
                  onBlur: () => setPointed(null),
                }
              : { 'aria-hidden': true })}
            className={cn(
              'absolute rounded-full transition-[left,top,opacity] duration-500 motion-reduce:transition-none',
              pointed?.item === item && 'z-10 outline outline-2 outline-offset-1 outline-foreground',
              pointed && pointed.item !== item && 'opacity-25'
            )}
            style={{ left: x - r, top: height - y - r }}
          >
            <Mark project={item} basis={basis} size={r * 2} />
            {mode === 'start' && (basis === 'end' || basis === 'target') && <Stop size={r * 2} />}
          </span>
        )
      })}
      {pointed && <Tip project={pointed.item} x={pointed.x} top={height + LIFE} width={width} />}
    </div>
  )
}

type LifeProps = {
  project: Project
  mode: Mode
  /** The bottom of its dot. */
  dot: { x: number; y: number }
  floor: number
  width: number
  at: (iso: string) => number
}

/**
 * A project's whole life on the floor of its lane, under the heap: dashed while
 * it is only talked about (or its start is unknown), solid while it is under
 * way, amber past its deadline, faint up to a deadline ahead. Small notches are
 * its steps. A thread ties the dot, which may have moved aside, to its day.
 */
function Life({ project: p, mode, dot, floor, width, at }: LifeProps) {
  const today = at(TODAY)
  const open = !p.endedOn
  const end = p.endedOn ? at(p.endedOn) : today
  const target = p.targetOn ? at(p.targetOn) : null
  const late = p.standing === 'overdue' && target !== null
  const passed = steps.get(p.key) ?? []

  const lines: Array<{ a: number; b: number; look: string }> = []
  // The earliest day known: a step can come before the day it was first named, or stand in for it.
  const first = [p.firstNamedOn, passed[0]].filter((on) => !!on).sort()[0]
  const until = p.startedOn ? at(p.startedOn) : end
  if (first && at(first) < until) lines.push({ a: at(first), b: until, look: 'border-t-2 border-dashed border-foreground/60' })
  if (p.startedOn) lines.push({ a: at(p.startedOn), b: end, look: 'border-t-[3px] border-foreground/80' })
  if (late) lines.push({ a: Math.max(target, p.startedOn ? at(p.startedOn) : 0), b: today, look: 'border-t-[3px] border-amber-500' })
  if (open && target !== null && target > today) lines.push({ a: today, b: target, look: 'border-t-[3px] border-foreground/25' })

  // What its days are, the ones to name first at the top: a name with no room is left to the tooltip.
  const days = [
    p.startedOn && { on: p.startedOn, text: 'inizio' },
    p.endedOn && { on: p.endedOn, text: p.standing === 'dropped' ? 'abbandonato' : 'concluso' },
    open && p.targetOn && { on: p.targetOn, text: 'previsto', due: true },
    p.firstNamedOn && { on: p.firstNamedOn, text: 'se ne parla' },
  ].filter((day) => !!day)
  const names: Array<{ text: string; left: number; wide: number; due?: boolean }> = []
  for (const day of days) {
    const text = `${day.text} ${day.on.slice(0, 4)}`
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

function Tip({ project: p, x, top, width }: { project: Project; x: number; top: number; width: number }) {
  const passed = steps.get(p.key) ?? []
  const dates = [
    p.firstNamedOn && `Se ne parla da ${month(p.firstNamedOn)}`,
    p.startedOn && `Iniziato a ${month(p.startedOn)}`,
    p.endedOn && `${p.standing === 'dropped' ? 'Abbandonato' : 'Concluso'} a ${month(p.endedOn)}`,
    !p.endedOn && p.targetOn && `Previsto per ${month(p.targetOn)}`,
    p.slip.moves > 0 && (p.slip.moves === 1 ? 'Scadenza spostata una volta' : `Scadenza spostata ${p.slip.moves} volte`),
    p.begun && !p.startedOn && 'Inizio non noto',
    passed.length > 0 && (passed.length === 1 ? `Una tappa, a ${month(passed[0])}` : `${passed.length} tappe, da ${month(passed[0])} a ${month(passed.at(-1)!)}`),
  ].filter(Boolean)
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
          <Mark project={p} basis="start" size={9} />
        </span>
        {STANDING[p.standing]}
        {!p.begun && p.standing === 'overdue' && ', non ancora iniziato'}
      </div>
      <div className="text-muted-foreground">
        {dates.map((line) => (
          <div key={String(line)}>{line}</div>
        ))}
      </div>
    </div>
  )
}
