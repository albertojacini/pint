export const idea =
  'Every project with any usable date, piled up in the lane of its Category: size says how much it matters, a faded dot that its start is unknown. Opening a lane names the major ones.'

import { useEffect, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { TODAY, terms, type Project } from './data'
import { pack, type Placed, type Sizes } from './pack'

type Mode = 'start' | 'end'
/** What the day a dot sits on is. */
type Basis = 'start' | 'named' | 'end' | 'target'

/** How many years past this one the line runs. */
const AHEAD = 4
const SIZES: Record<'closed' | 'open' | 'phone', Sizes> = {
  closed: [4, 6, 11, 16],
  open: [6, 9, 13, 18],
  phone: [3, 5, 9, 13],
}
/** A major project's row in an open lane; on a phone its name has a line of its own. */
const ROW = 24
const ROW_PHONE = 38

const toYear = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return y + (m - 1) / 12 + (d - 1) / 365
}
const MONTH = new Intl.DateTimeFormat('it', { year: 'numeric', month: 'long', timeZone: 'UTC' })
const month = (iso: string) => MONTH.format(new Date(iso))

/** The day a project is placed on, and what that day is; null when it has none. */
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

export function EveryProject({ projects }: { projects: Project[] }) {
  const [mode, setMode] = useState<Mode>('start')
  const [opened, setOpened] = useState<string | null>(null)
  const plot = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(plot.current!)
    return () => observer.disconnect()
  }, [])

  // One line of time for both modes, so switching moves the dots and not the years.
  const days = projects.flatMap((p) => dayOf(p, 'start')?.on ?? [])
  const from = Math.floor(Math.min(...[...days, terms[0].start].map(toYear)))
  const to = Number(TODAY.slice(0, 4)) + 1 + AHEAD
  const at = (iso: string) => ((Math.min(to, Math.max(from, toYear(iso))) - from) / (to - from)) * width
  const now = at(TODAY)
  const phone = width < 560

  const byRoot = new Map<string, Project[]>()
  for (const p of projects) byRoot.set(p.root.key, [...(byRoot.get(p.root.key) ?? []), p])
  const lanes = [...byRoot.values()]
    .map((all) => ({ root: all[0].root, all, weight: all.reduce((n, p) => n + p.relevance, 0) }))
    .sort((a, b) => b.weight - a.weight)
  const shown = projects.filter((p) => dayOf(p, mode)).length

  const years: number[] = []
  for (let year = Math.ceil(from / 5) * 5; year < to; year += 5) years.push(year)

  return (
    <section>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h4 className="text-sm font-semibold">
          {mode === 'start' ? 'Quando sono nati i progetti' : 'Quando finiscono i progetti'}
          <span className="ml-3 font-normal text-muted-foreground">
            {shown} di {projects.length} hanno una data
          </span>
        </h4>
        <span className="flex overflow-hidden rounded border text-xs">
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
      <Legend mode={mode} />

      <div className="relative mt-4 text-xs leading-4">
        {/* The Administrations, today and the years, behind every lane. */}
        <div ref={plot} aria-hidden className="absolute inset-y-0 left-0 right-0 md:left-[15.5rem]">
          {width > 0 && (
            <>
              {terms.map((term, n) => {
                const left = at(term.start)
                return (
                  <div
                    key={term.key}
                    className={cn('absolute bottom-5 top-0 border-l border-foreground/20', n % 2 === 0 && 'bg-muted/50')}
                    style={{ left, width: (term.end ? at(term.end) : now) - left }}
                  >
                    <span className="block truncate pl-1 tabular-nums text-muted-foreground">
                      {term.start.slice(0, 4)}
                      {term.end && `–${term.end.slice(2, 4)}`}
                    </span>
                  </div>
                )
              })}
              <div className="absolute bottom-4 top-0 w-px bg-foreground/70" style={{ left: now }} />
              {years
                .filter((year) => Math.abs(at(`${year}-01-01`) - now) > 30)
                .map((year) => (
                  <span key={year} className="absolute bottom-0 -translate-x-1/2 tabular-nums text-muted-foreground" style={{ left: Math.max(14, at(`${year}-01-01`)) }}>
                    {year}
                  </span>
                ))}
              <span className="absolute bottom-0 -translate-x-1/2 font-semibold" style={{ left: now }}>
                Oggi
              </span>
            </>
          )}
        </div>

        <div className="relative pb-5 pt-5">
          {lanes.map(({ root, all }) => (
            <Lane
              key={root.key}
              title={root.titleIt}
              projects={all}
              mode={mode}
              width={width}
              at={at}
              drift={Math.max(6, Math.round((width / (to - from)) * 0.25))}
              phone={phone}
              open={opened === root.key}
              onToggle={() => setOpened(opened === root.key ? null : root.key)}
            />
          ))}
        </div>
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
  phone: boolean
  open: boolean
  onToggle: () => void
}

function Lane({ title, projects, mode, width, at, drift, phone, open, onToggle }: LaneProps) {
  const [pointed, setPointed] = useState<{ item: Project; x: number; top: number } | null>(null)
  const dated = projects.filter((p) => dayOf(p, mode))
  const undated = projects.filter((p) => !dayOf(p, mode))
  const sizes = phone ? SIZES.phone : open ? SIZES.open : SIZES.closed
  // Open, the major ones leave the heap for a row each, with their name and life.
  const rows = open
    ? dated.filter((p) => p.relevance >= 3).sort((a, b) => dayOf(a, mode)!.on.localeCompare(dayOf(b, mode)!.on))
    : []
  const { placed, height: heap } =
    width > 0
      ? pack(
          dated
            .filter((p) => !rows.includes(p))
            .map((item) => ({ item, x: at(dayOf(item, mode)!.on), r: sizes[item.relevance - 1] / 2 })),
          width,
          drift,
          at(TODAY)
        )
      : { placed: [], height: 0 }
  const rowHeight = phone ? ROW_PHONE : ROW
  const rowsHeight = rows.length * rowHeight
  const height = Math.max(18, rowsHeight + heap + 6)

  // The small dots are too small to hit: the nearest one answers.
  const point = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - box.left
    const y = e.clientY - box.top
    const row = rows[Math.floor(y / rowHeight)]
    if (row) return setPointed({ item: row, x: at(dayOf(row, mode)!.on), top: (rows.indexOf(row) + 1) * rowHeight })
    let near: Placed<Project> | null = null
    let least = 14
    for (const dot of placed) {
      const away = Math.hypot(dot.x - x, height - dot.y - y) - dot.r
      if (away < least) [near, least] = [dot, away]
    }
    setPointed(near && { item: near.item, x: near.x, top: height - near.y + near.r + 6 })
  }

  return (
    <div className="border-b border-foreground/15 md:grid md:grid-cols-[15.5rem_1fr]">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={cn('group flex w-full items-end gap-1 pb-0.5 pt-2 text-left md:pr-3', open ? 'md:self-start' : 'md:self-end')}
      >
        <ChevronRight aria-hidden className={cn('mb-0.5 h-3 w-3 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', open && 'rotate-90')} />
        <span className={cn('rounded bg-background/80 group-hover:underline md:bg-transparent', open && 'font-semibold')}>
          {title}{' '}
          <span className="whitespace-nowrap font-normal tabular-nums text-muted-foreground">
            {dated.length === projects.length ? projects.length : `${dated.length} di ${projects.length}`}
          </span>
        </span>
      </button>

      <div
        className="relative mt-1 touch-pan-y"
        style={{ height }}
        onPointerMove={point}
        onPointerDown={point}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setPointed(null)}
      >
        {rows.map((p, n) => (
          <Row key={p.key} project={p} mode={mode} top={n * rowHeight} phone={phone} width={width} at={at} size={sizes[p.relevance - 1]} />
        ))}
        {placed.map(({ item, x, y, r }) => {
          const { basis } = dayOf(item, mode)!
          const major = item.relevance >= 3
          return (
            <span
              key={item.key}
              // The major ones can be reached by keyboard; the others are in the full list.
              {...(major
                ? {
                    tabIndex: 0,
                    role: 'img',
                    'aria-label': item.title,
                    onFocus: () => setPointed({ item, x, top: height - y + r + 6 }),
                    onBlur: () => setPointed(null),
                  }
                : { 'aria-hidden': true })}
              className={cn(
                'absolute rounded-full transition-[left,top] duration-500 motion-reduce:transition-none',
                pointed?.item === item && 'z-10 outline outline-2 outline-offset-1 outline-foreground'
              )}
              style={{ left: x - r, top: height - y - r }}
            >
              <Mark project={item} basis={basis} size={r * 2} />
              {mode === 'start' && (basis === 'end' || basis === 'target') && <Stop size={r * 2} />}
            </span>
          )
        })}
        {pointed && <Tip project={pointed.item} x={pointed.x} top={pointed.top} width={width} />}
      </div>

      {open && (
        <div className="space-y-1 pb-3 pt-2 text-muted-foreground md:col-start-2">
          {undated.length > 0 && (
            <p className="max-w-prose">
              {mode === 'start' ? 'Senza una data di inizio, di annuncio o di fine: ' : 'Senza una fine, né reale né prevista: '}
              {undated.slice(0, 4).map((p) => p.title).join('; ')}
              {undated.length > 4 && ` e altri ${undated.length - 4}`}.
            </p>
          )}
          <a href="#" className="inline-block text-foreground underline underline-offset-2">
            Vedi tutti i progetti di {title}
          </a>
        </div>
      )}
    </div>
  )
}

/** A major project in an open lane: its life as far as it is known, and its name. */
function Row({ project: p, mode, top, phone, width, at, size }: { project: Project; mode: Mode; top: number; phone: boolean; width: number; at: (iso: string) => number; size: number }) {
  const { on, basis } = dayOf(p, mode)!
  const x = at(on)
  const today = at(TODAY)
  const end = p.endedOn ? at(p.endedOn) : p.begun ? today : null
  const segments: Array<[number, number, string]> = []
  // Named but not started, as far as anybody says: dashed.
  if (p.firstNamedOn) segments.push([at(p.firstNamedOn), p.startedOn ? at(p.startedOn) : (end ?? today), 'border-t border-dashed border-foreground/40'])
  if (p.startedOn && end !== null) segments.push([at(p.startedOn), end, 'border-t-2 border-foreground/60'])
  if (!p.endedOn && p.targetOn && at(p.targetOn) > today) segments.push([today, at(p.targetOn), 'border-t-2 border-foreground/20'])
  const first = Math.min(x, ...segments.map(([a]) => a))
  const last = Math.max(x, ...segments.map(([, b]) => b))
  const middle = phone ? 'top-[26px]' : 'top-1/2'
  // The name goes where there is more room.
  const before = first > width - last
  return (
    <div className="absolute inset-x-0" style={{ top, height: phone ? ROW_PHONE : ROW }}>
      {segments.map(([a, b, line]) => (
        <span key={line} aria-hidden className={cn('absolute', middle, line)} style={{ left: a, width: Math.max(0, b - a) }} />
      ))}
      <span className={cn('absolute -translate-x-1/2 -translate-y-1/2', middle)} style={{ left: x }}>
        <span className="relative block rounded-full bg-background">
          <Mark project={p} basis={basis} size={size} />
          {mode === 'start' && (basis === 'end' || basis === 'target') && <Stop size={size} />}
        </span>
      </span>
      <span
        className={cn('absolute truncate rounded bg-background/80 px-1', phone ? 'top-0' : 'top-1/2 -translate-y-1/2')}
        style={
          phone
            ? { left: 0, maxWidth: width }
            : Math.max(first, width - last) < 220
              ? { left: x + size / 2 + 12 } // no room beside a long life: on its line
              : before
            ? { right: width - first + size / 2 + 2, maxWidth: first - size / 2 - 2 }
            : { left: last + size / 2 + 2, maxWidth: width - last - size / 2 - 2 }
        }
      >
        {p.title}
      </span>
    </div>
  )
}

function Tip({ project: p, x, top, width }: { project: Project; x: number; top: number; width: number }) {
  const dates = [
    p.firstNamedOn && `Se ne parla da ${month(p.firstNamedOn)}`,
    p.startedOn && `Iniziato a ${month(p.startedOn)}`,
    p.endedOn && `${p.standing === 'dropped' ? 'Abbandonato' : 'Concluso'} a ${month(p.endedOn)}`,
    !p.endedOn && p.targetOn && `Previsto per ${month(p.targetOn)}`,
    p.slip.moves > 0 && (p.slip.moves === 1 ? 'Scadenza spostata una volta' : `Scadenza spostata ${p.slip.moves} volte`),
    p.begun && !p.startedOn && 'Inizio non noto',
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
