'use client'

import { useMemo, useRef, useState } from 'react'
import { FileText, Gavel, Megaphone, Search, Vote, Flag, Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/cn'

// ============================================================================
// AdministrationTimeline
// ----------------------------------------------------------------------------
// One shared time axis for everything that happens around an entity's
// government: administrations (terms), giunta changes, provisions (as bars
// with change dots), events and context indicators. A "now" line splits the
// solid past from the dashed future (planned changes, initiative horizons).
//
// Reading modes:
// - Multi-year lanes (left): the shape of the term(s). Semantic zoom hides
//   low-relevance changes/events when zoomed out.
// - Period digest (right): what happened in the selected range, news-style.
//   Default range = the last 7 days. Drag on the axis to select any range.
//
// All props are plain serializable data (ISO dates 'YYYY-MM-DD').
// ============================================================================

export type TimelineAdministration = {
  id: string
  name: string
  mayor?: string
  termStart: string
  termEnd: string | null // null = ongoing, drawn up to the timeline end
}

export type TimelineMemberChange = {
  id: string
  date: string
  person: string
  role: string
  kind: 'in' | 'out'
  relevance?: number
}

export type TimelineChange = {
  id: string
  date: string
  type: 'actual' | 'planned'
  label: string
  relevance?: number
}

export type TimelineSegment = {
  from: string // segment runs until the next segment's `from` (or the bar end)
  label?: string // e.g. "35%"
  intensity: number // 0-1, mapped to bar opacity (e.g. parameter level)
}

export type TimelineProvision = {
  id: string
  title: string
  theme: string // TimelineTheme.id
  startsOn: string | null // null = started before the visible window
  endsOn: string | null // null = open-ended
  relevance?: number
  segments?: TimelineSegment[]
  changes: TimelineChange[]
}

export type TimelineEventType = 'ruling' | 'resolution' | 'announcement' | 'investigation' | 'election' | 'milestone'

export type TimelineEvent = {
  id: string
  date: string
  type: TimelineEventType
  title: string
  relevance?: number
}

export type TimelineIndicator = {
  id: string
  label: string
  unit: string
  points: Array<{ date: string; value: number }>
  note?: string // e.g. "dati parziali"
}

export type TimelineTheme = {
  id: string
  label: string
  color: 'purple' | 'blue' | 'cyan' | 'teal' | 'green' | 'orange' | 'pink' | 'slate'
}

export interface AdministrationTimelineProps {
  now: string
  administrations: TimelineAdministration[]
  elections?: Array<{ date: string; label: string; planned?: boolean }>
  members: TimelineMemberChange[]
  themes: TimelineTheme[]
  provisions: TimelineProvision[]
  events: TimelineEvent[]
  indicators?: TimelineIndicator[]
  // Initial visible window; defaults to the administration active at `now`.
  initialWindow?: { from: string; to: string }
  // Initial digest range in days ending at `now`; defaults to 7.
  initialDigestDays?: number
}

// ============================================================================
// Date helpers (UTC, day precision)
// ============================================================================

const DAY = 86_400_000

function toMs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, (m ?? 1) - 1, d ?? 1)
}

function fmt(ms: number, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Date(ms).toLocaleDateString('it-IT', { timeZone: 'UTC', ...opts })
}

function addYears(ms: number, years: number) {
  const d = new Date(ms)
  return Date.UTC(d.getUTCFullYear() + years, d.getUTCMonth(), d.getUTCDate())
}

// Semantic zoom: the wider the window, the higher the relevance bar.
function autoMinRelevance(spanMs: number) {
  const years = spanMs / (365 * DAY)
  if (years > 8) return 7
  if (years > 3) return 5
  if (years > 1) return 3
  return 1
}

function ticksFor(from: number, to: number): Array<{ ms: number; label: string; major: boolean }> {
  const years = (to - from) / (365 * DAY)
  const ticks: Array<{ ms: number; label: string; major: boolean }> = []
  const start = new Date(from)
  if (years > 2) {
    const step = years > 16 ? 2 : 1
    for (let y = start.getUTCFullYear(); y <= new Date(to).getUTCFullYear(); y++) {
      const ms = Date.UTC(y, 0, 1)
      if (ms >= from && ms <= to && y % step === 0) ticks.push({ ms, label: String(y), major: true })
    }
  } else {
    const monthStep = years > 1 ? 3 : 1
    let y = start.getUTCFullYear()
    let m = start.getUTCMonth()
    while (Date.UTC(y, m, 1) <= to) {
      const ms = Date.UTC(y, m, 1)
      if (ms >= from && m % monthStep === 0) {
        ticks.push({ ms, label: m === 0 ? String(y) : fmt(ms, { month: 'short' }), major: m === 0 })
      }
      m++
      if (m > 11) { m = 0; y++ }
    }
  }
  return ticks
}

const THEME_HSL: Record<TimelineTheme['color'], string> = {
  purple: 'var(--tag-purple)',
  blue: 'var(--tag-blue)',
  cyan: 'var(--tag-cyan)',
  teal: 'var(--tag-teal)',
  green: 'var(--tag-green)',
  orange: 'var(--tag-orange)',
  pink: 'var(--tag-pink)',
  slate: 'var(--tag-slate)',
}

const EVENT_ICON: Record<TimelineEventType, typeof Gavel> = {
  ruling: Gavel,
  resolution: FileText,
  announcement: Megaphone,
  investigation: Search,
  election: Vote,
  milestone: Flag,
}

const EVENT_LABEL: Record<TimelineEventType, string> = {
  ruling: 'Sentenza',
  resolution: 'Delibera',
  announcement: 'Annuncio',
  investigation: 'Inchiesta',
  election: 'Elezioni',
  milestone: 'Evento',
}

const LABEL_W = 210 // px, left label column

type Hover = { x: number; y: number; title: string; meta: string } | null

// ============================================================================
// Digest items: everything in a range, flattened
// ============================================================================

export type DigestItem = {
  id: string
  date: number
  kind: 'change' | 'event' | 'member' | 'start' | 'end'
  planned: boolean
  title: string
  context: string // provision title / event type / role
  themeId?: string
}

export function collectDigestItems(
  props: Pick<AdministrationTimelineProps, 'provisions' | 'events' | 'members' | 'now'>,
  from: number,
  to: number
): DigestItem[] {
  const now = toMs(props.now)
  const inRange = (ms: number) => ms >= from && ms <= to
  const items: DigestItem[] = []
  for (const p of props.provisions) {
    if (p.startsOn && inRange(toMs(p.startsOn))) {
      items.push({ id: `${p.id}-start`, date: toMs(p.startsOn), kind: 'start', planned: toMs(p.startsOn) > now, title: `Nuova misura: ${p.title}`, context: p.title, themeId: p.theme })
    }
    if (p.endsOn && inRange(toMs(p.endsOn))) {
      items.push({ id: `${p.id}-end`, date: toMs(p.endsOn), kind: 'end', planned: toMs(p.endsOn) > now, title: `Fine prevista: ${p.title}`, context: p.title, themeId: p.theme })
    }
    for (const c of p.changes) {
      if (inRange(toMs(c.date))) {
        items.push({ id: c.id, date: toMs(c.date), kind: 'change', planned: c.type === 'planned', title: c.label, context: p.title, themeId: p.theme })
      }
    }
  }
  for (const e of props.events) {
    if (inRange(toMs(e.date))) {
      items.push({ id: e.id, date: toMs(e.date), kind: 'event', planned: toMs(e.date) > now, title: e.title, context: EVENT_LABEL[e.type] })
    }
  }
  for (const m of props.members) {
    if (inRange(toMs(m.date))) {
      items.push({ id: m.id, date: toMs(m.date), kind: 'member', planned: false, title: `${m.person} ${m.kind === 'in' ? 'entra in giunta' : 'lascia la giunta'}`, context: m.role })
    }
  }
  return items.sort((a, b) => b.date - a.date)
}

// ============================================================================
// Main component
// ============================================================================

export function AdministrationTimeline(props: AdministrationTimelineProps) {
  const { administrations, elections = [], members, themes, provisions, events, indicators = [] } = props
  const now = toMs(props.now)

  const current = administrations.find(
    (a) => toMs(a.termStart) <= now && (a.termEnd === null || toMs(a.termEnd) >= now)
  )

  const termWindow = current
    ? {
        from: toMs(current.termStart) - 120 * DAY, // margin so term-start markers aren't clipped
        to: current.termEnd ? Math.max(toMs(current.termEnd), now + 180 * DAY) : addYears(now, 1),
      }
    : null
  const defaultWindow = props.initialWindow
    ? { from: toMs(props.initialWindow.from), to: toMs(props.initialWindow.to) }
    : termWindow ?? { from: addYears(now, -5), to: addYears(now, 1) }

  const [win, setWin] = useState(defaultWindow)
  const [relevanceOffset, setRelevanceOffset] = useState(0)
  const [range, setRange] = useState({ from: now - (props.initialDigestDays ?? 7) * DAY, to: now })
  const [hover, setHover] = useState<Hover>(null)
  const [drag, setDrag] = useState<{ start: number; current: number } | null>(null)
  const axisRef = useRef<HTMLDivElement>(null)

  const span = win.to - win.from
  const minRelevance = Math.min(10, Math.max(1, autoMinRelevance(span) + relevanceOffset))
  const x = (ms: number) => ((ms - win.from) / span) * 100
  const clampPct = (v: number) => Math.min(100, Math.max(0, v))
  const visible = (ms: number) => ms >= win.from && ms <= win.to
  const passes = (r?: number) => (r ?? 5) >= minRelevance
  const ticks = useMemo(() => ticksFor(win.from, win.to), [win.from, win.to])

  const showHover = (e: React.MouseEvent, title: string, meta: string) =>
    setHover({ x: e.clientX, y: e.clientY, title, meta })
  const hideHover = () => setHover(null)

  // ---- Brushing on the axis --------------------------------------------------
  const msFromClientX = (clientX: number) => {
    const rect = axisRef.current!.getBoundingClientRect()
    const pct = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    return win.from + pct * span
  }
  const onAxisDown = (e: React.MouseEvent) => {
    const ms = msFromClientX(e.clientX)
    setDrag({ start: ms, current: ms })
  }
  const onAxisMove = (e: React.MouseEvent) => {
    if (drag) setDrag({ ...drag, current: msFromClientX(e.clientX) })
  }
  const onAxisUp = (e: React.MouseEvent) => {
    if (!drag) return
    const end = msFromClientX(e.clientX)
    const a = Math.min(drag.start, end)
    const b = Math.max(drag.start, end)
    // A simple click selects the month around the point
    setRange(b - a < span / 200 ? { from: a - 15 * DAY, to: a + 15 * DAY } : { from: a, to: b })
    setDrag(null)
  }
  const shownRange = drag
    ? { from: Math.min(drag.start, drag.current), to: Math.max(drag.start, drag.current) }
    : range

  // ---- Zoom presets ----------------------------------------------------------
  const presets: Array<{ label: string; win: { from: number; to: number } }> = [
    ...(termWindow ? [{ label: 'Mandato attuale', win: termWindow }] : []),
    { label: '2 anni', win: { from: addYears(now, -2), to: addYears(now, 0.5) } },
    { label: '10 anni', win: { from: addYears(now, -10), to: addYears(now, 1) } },
    {
      label: 'Tutto',
      win: {
        from: Math.min(...administrations.map((a) => toMs(a.termStart))),
        to: Math.max(now, ...provisions.map((p) => (p.endsOn ? toMs(p.endsOn) : now))) + 180 * DAY,
      },
    },
  ]

  const themeById = Object.fromEntries(themes.map((t) => [t.id, t]))

  return (
    <div className="flex flex-col xl:flex-row gap-4">
      <div className="flex-1 min-w-0 rounded-lg border bg-card">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
          {presets.map((p) => (
            <button
              key={p.label}
              onClick={() => setWin(p.win)}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                win.from === p.win.from && win.to === p.win.to
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:text-foreground'
              )}
            >
              {p.label}
            </button>
          ))}
          <button
            onClick={() => setWin({ from: range.from - (range.to - range.from) * 0.5, to: range.to + (range.to - range.from) * 0.5 })}
            className="rounded-md px-2.5 py-1 text-xs font-medium bg-muted text-muted-foreground hover:text-foreground"
          >
            Zoom sulla selezione
          </button>
          <div className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
            <span>Rilevanza ≥ {minRelevance}</span>
            <button onClick={() => setRelevanceOffset((o) => o - 1)} className="rounded p-0.5 hover:bg-muted" aria-label="Mostra più dettagli">
              <Minus className="h-3 w-3" />
            </button>
            <button onClick={() => setRelevanceOffset((o) => o + 1)} className="rounded p-0.5 hover:bg-muted" aria-label="Mostra meno dettagli">
              <Plus className="h-3 w-3" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="relative min-w-[880px] py-2">
            {/* Overlay: gridlines, selection, now line */}
            <div className="pointer-events-none absolute inset-y-0 right-3" style={{ left: LABEL_W }}>
              {ticks.map((t) => (
                <div key={t.ms} className={cn('absolute inset-y-0 border-l', t.major ? 'border-border' : 'border-border/40')} style={{ left: `${x(t.ms)}%` }} />
              ))}
              <div
                className="absolute inset-y-0 bg-primary/[0.06] border-x border-primary/30"
                style={{ left: `${clampPct(x(shownRange.from))}%`, width: `${Math.max(0.3, clampPct(x(shownRange.to)) - clampPct(x(shownRange.from)))}%` }}
              />
              {visible(now) && (
                <div className="absolute inset-y-0 border-l-2 border-negative/70" style={{ left: `${x(now)}%` }}>
                  <span className="absolute -top-0.5 left-1 rounded bg-negative px-1 text-[10px] font-semibold text-white">oggi</span>
                </div>
              )}
            </div>

            {/* Axis (drag to select a range) */}
            <Row label={<span className="text-[10px] uppercase tracking-wide text-muted-foreground">trascina per selezionare</span>}>
              <div
                ref={axisRef}
                className="relative h-6 cursor-crosshair select-none"
                onMouseDown={onAxisDown}
                onMouseMove={onAxisMove}
                onMouseUp={onAxisUp}
                onMouseLeave={onAxisUp}
              >
                {ticks.map((t) => (
                  <span key={t.ms} className={cn('absolute top-1 -translate-x-1/2 text-[10px] tabular-nums', t.major ? 'font-semibold' : 'text-muted-foreground')} style={{ left: `${x(t.ms)}%` }}>
                    {t.label}
                  </span>
                ))}
              </div>
            </Row>

            {/* Administrations band */}
            <SectionLabel>Governo</SectionLabel>
            <Row label="Amministrazione">
              <div className="relative h-7">
                {administrations.map((a, i) => {
                  const s = toMs(a.termStart)
                  const e = a.termEnd ? toMs(a.termEnd) : win.to
                  if (e < win.from || s > win.to) return null
                  const left = clampPct(x(s))
                  const right = clampPct(x(e))
                  const future = a.termEnd && toMs(a.termEnd) > now
                  return (
                    <div
                      key={a.id}
                      className={cn(
                        'absolute top-0.5 h-6 overflow-hidden rounded-sm border px-1.5 text-[11px] font-medium leading-6 whitespace-nowrap',
                        i % 2 ? 'bg-foreground/[0.10]' : 'bg-foreground/[0.04]'
                      )}
                      style={{ left: `${left}%`, width: `${right - left}%` }}
                      onMouseMove={(ev) => showHover(ev, a.name, `${fmt(s)} → ${a.termEnd ? fmt(toMs(a.termEnd)) : 'in corso'}${a.mayor ? ` · ${a.mayor}` : ''}`)}
                      onMouseLeave={hideHover}
                    >
                      {future && (
                        <div
                          className="absolute inset-y-0 right-0 bg-[repeating-linear-gradient(45deg,transparent,transparent_4px,hsl(var(--border))_4px,hsl(var(--border))_5px)]"
                          style={{ width: `${((e - now) / (e - s)) * 100}%` }}
                        />
                      )}
                      <span className="relative">{a.name}</span>
                    </div>
                  )
                })}
                {elections.filter((el) => visible(toMs(el.date))).map((el) => (
                  <div
                    key={el.date}
                    className={cn('absolute top-1.5 h-4 w-4 -translate-x-1/2 rotate-45 border-2 border-foreground', el.planned ? 'bg-background border-dashed' : 'bg-foreground')}
                    style={{ left: `${x(toMs(el.date))}%` }}
                    onMouseMove={(ev) => showHover(ev, el.label, `${fmt(toMs(el.date))}${el.planned ? ' · prevista' : ''}`)}
                    onMouseLeave={hideHover}
                  />
                ))}
              </div>
            </Row>
            <Row label="Giunta">
              <div className="relative h-6">
                {members.filter((m) => visible(toMs(m.date)) && passes(m.relevance)).map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      'absolute top-1 flex h-4 w-4 -translate-x-1/2 items-center justify-center rounded-full text-[10px] font-bold',
                      m.kind === 'in' ? 'border-2 border-positive bg-background text-positive' : 'bg-negative text-white'
                    )}
                    style={{ left: `${x(toMs(m.date))}%` }}
                    onMouseMove={(ev) => showHover(ev, `${m.person} ${m.kind === 'in' ? 'entra' : 'esce'}`, `${fmt(toMs(m.date))} · ${m.role}`)}
                    onMouseLeave={hideHover}
                  >
                    {m.kind === 'in' ? '+' : '×'}
                  </div>
                ))}
              </div>
            </Row>

            {/* Provisions by theme */}
            {themes.map((theme) => {
              const rows = provisions.filter((p) => {
                if (p.theme !== theme.id) return false
                const s = p.startsOn ? toMs(p.startsOn) : -Infinity
                const e = p.endsOn ? toMs(p.endsOn) : Infinity
                return e >= win.from && s <= win.to
              })
              if (rows.length === 0) return null
              const color = THEME_HSL[theme.color]
              return (
                <div key={theme.id}>
                  <SectionLabel color={color}>{theme.label}</SectionLabel>
                  {rows.map((p) => (
                    <Row key={p.id} label={<span className="truncate text-xs" title={p.title}>{p.title}</span>}>
                      <ProvisionBar
                        provision={p}
                        color={color}
                        now={now}
                        win={win}
                        x={x}
                        passes={passes}
                        onHover={showHover}
                        onLeave={hideHover}
                      />
                    </Row>
                  ))}
                </div>
              )
            })}

            {/* Events */}
            <SectionLabel>Eventi</SectionLabel>
            <Row label="Eventi">
              <div className="relative h-7">
                {events.filter((e) => visible(toMs(e.date)) && passes(e.relevance)).map((e) => {
                  const Icon = EVENT_ICON[e.type]
                  const future = toMs(e.date) > now
                  return (
                    <div
                      key={e.id}
                      className={cn(
                        'absolute top-0.5 flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-full border bg-background shadow-sm',
                        e.type === 'investigation' && 'border-negative text-negative',
                        future && 'border-dashed opacity-70'
                      )}
                      style={{ left: `${x(toMs(e.date))}%` }}
                      onMouseMove={(ev) => showHover(ev, e.title, `${fmt(toMs(e.date))} · ${EVENT_LABEL[e.type]}`)}
                      onMouseLeave={hideHover}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                  )
                })}
              </div>
            </Row>

            {/* Context indicators */}
            {indicators.length > 0 && <SectionLabel>Contesto</SectionLabel>}
            {indicators.map((ind) => (
              <Row
                key={ind.id}
                label={
                  <span className="text-xs">
                    {ind.label}
                    {ind.note && <span className="ml-1 rounded bg-warning/15 px-1 text-[10px] text-warning">{ind.note}</span>}
                  </span>
                }
              >
                <IndicatorSparkline indicator={ind} x={x} visible={visible} onHover={showHover} onLeave={hideHover} />
              </Row>
            ))}
          </div>
        </div>

        <Legend />
      </div>

      <PeriodDigest
        items={collectDigestItems(props, range.from, range.to)}
        from={range.from}
        to={range.to}
        now={now}
        themeById={themeById}
        administration={current}
        onPreset={(days) => setRange({ from: now - days * DAY, to: now })}
        lastActivity={collectDigestItems(props, -Infinity, now)[0]}
      />

      {hover && (
        <div
          className="pointer-events-none fixed z-50 max-w-xs rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-md"
          style={{ left: hover.x + 12, top: hover.y + 12 }}
        >
          <div className="font-medium">{hover.title}</div>
          <div className="text-muted-foreground">{hover.meta}</div>
        </div>
      )}
    </div>
  )
}

// ============================================================================
// Pieces
// ============================================================================

function Row({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center pr-3">
      <div className="shrink-0 truncate px-3 text-xs" style={{ width: LABEL_W }}>
        {label}
      </div>
      <div className="relative min-w-0 flex-1">{children}</div>
    </div>
  )
}

function SectionLabel({ children, color }: { children: React.ReactNode; color?: string }) {
  return (
    <div className="mt-3 mb-1 flex items-center gap-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
      {color && <span className="h-2 w-2 rounded-full" style={{ background: `hsl(${color})` }} />}
      {children}
    </div>
  )
}

function ProvisionBar({
  provision: p,
  color,
  now,
  win,
  x,
  passes,
  onHover,
  onLeave,
}: {
  provision: TimelineProvision
  color: string
  now: number
  win: { from: number; to: number }
  x: (ms: number) => number
  passes: (r?: number) => boolean
  onHover: (e: React.MouseEvent, title: string, meta: string) => void
  onLeave: () => void
}) {
  const start = Math.max(win.from, p.startsOn ? toMs(p.startsOn) : win.from)
  const end = Math.min(win.to, p.endsOn ? toMs(p.endsOn) : win.to)
  const openEnded = !p.endsOn

  // Segments → [from, to, intensity, label]; without segments, one full bar.
  const segs = (p.segments && p.segments.length > 0
    ? p.segments
    : [{ from: p.startsOn ?? '1900-01-01', intensity: 0.75 } as TimelineSegment]
  ).map((s, i, arr) => ({
    from: Math.max(start, toMs(s.from)),
    to: Math.min(end, i < arr.length - 1 ? toMs(arr[i + 1].from) : end),
    intensity: s.intensity,
    label: s.label,
  })).filter((s) => s.to > s.from)

  return (
    <div className="relative h-6">
      {segs.map((s, i) => {
        // Split each segment into past (solid) and future (hatched)
        const pastTo = Math.min(s.to, now)
        const futFrom = Math.max(s.from, now)
        const widthPct = x(s.to) - x(s.from)
        return (
          <div key={i}>
            {pastTo > s.from && (
              <div
                className="absolute top-1 h-4"
                style={{
                  left: `${x(s.from)}%`,
                  width: `${x(pastTo) - x(s.from)}%`,
                  background: `hsl(${color} / ${0.25 + s.intensity * 0.65})`,
                }}
              />
            )}
            {s.to > futFrom && (
              <div
                className="absolute top-1 h-4 border-y border-dashed"
                style={{
                  left: `${x(futFrom)}%`,
                  width: `${x(s.to) - x(futFrom)}%`,
                  borderColor: `hsl(${color})`,
                  background: `repeating-linear-gradient(45deg, hsl(${color} / 0.12), hsl(${color} / 0.12) 4px, transparent 4px, transparent 8px)`,
                }}
              />
            )}
            {s.label && widthPct > 4 && (
              <span className="pointer-events-none absolute top-1 h-4 px-1 text-[10px] font-semibold leading-4 text-white mix-blend-normal" style={{ left: `${x(s.from)}%`, textShadow: '0 0 2px rgba(0,0,0,.4)' }}>
                {s.label}
              </span>
            )}
          </div>
        )
      })}
      {/* Hover target for the whole bar */}
      <div
        className="absolute top-1 h-4"
        style={{ left: `${x(start)}%`, width: `${x(end) - x(start)}%` }}
        onMouseMove={(e) =>
          onHover(e, p.title, `${p.startsOn ? fmt(toMs(p.startsOn)) : '…'} → ${p.endsOn ? fmt(toMs(p.endsOn)) : 'senza scadenza'}`)
        }
        onMouseLeave={onLeave}
      />
      {openEnded && end >= win.to && <span className="absolute right-0 top-1 text-[10px] leading-4" style={{ color: `hsl(${color})` }}>→</span>}
      {p.changes.filter((c) => toMs(c.date) >= win.from && toMs(c.date) <= win.to && passes(c.relevance)).map((c) => (
        <div
          key={c.id}
          className="absolute top-1.5 h-3 w-3 -translate-x-1/2 rounded-full border-2"
          style={{
            left: `${x(toMs(c.date))}%`,
            borderColor: `hsl(${color})`,
            background: c.type === 'actual' ? 'hsl(var(--background))' : 'transparent',
            boxShadow: c.type === 'actual' ? `inset 0 0 0 2px hsl(${color})` : undefined,
            borderStyle: c.type === 'planned' ? 'dashed' : 'solid',
          }}
          onMouseMove={(e) => onHover(e, c.label, `${fmt(toMs(c.date))} · ${c.type === 'actual' ? 'avvenuto' : 'previsto'}`)}
          onMouseLeave={onLeave}
        />
      ))}
    </div>
  )
}

function IndicatorSparkline({
  indicator,
  x,
  visible,
  onHover,
  onLeave,
}: {
  indicator: TimelineIndicator
  x: (ms: number) => number
  visible: (ms: number) => boolean
  onHover: (e: React.MouseEvent, title: string, meta: string) => void
  onLeave: () => void
}) {
  const pts = indicator.points.map((p) => ({ ms: toMs(p.date), value: p.value }))
  const values = pts.map((p) => p.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const y = (v: number) => (max === min ? 50 : 90 - ((v - min) / (max - min)) * 80)
  const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.ms)},${y(p.value)}`).join(' ')
  return (
    <div className="relative h-10">
      <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d={path} fill="none" stroke="hsl(var(--foreground))" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </svg>
      {pts.filter((p) => visible(p.ms)).map((p) => (
        <div
          key={p.ms}
          className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground"
          style={{ left: `${x(p.ms)}%`, top: `${y(p.value)}%` }}
          onMouseMove={(e) => onHover(e, `${indicator.label}: ${p.value} ${indicator.unit}`, fmt(p.ms, { year: 'numeric' }))}
          onMouseLeave={onLeave}
        />
      ))}
    </div>
  )
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-3 py-2 text-[11px] text-muted-foreground">
      <span className="flex items-center gap-1.5"><span className="h-3 w-6 bg-tag-blue/80" /> in vigore</span>
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-6 border-y border-dashed border-tag-blue bg-[repeating-linear-gradient(45deg,hsl(var(--tag-blue)/0.15),hsl(var(--tag-blue)/0.15)_4px,transparent_4px,transparent_8px)]" /> previsto
      </span>
      <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-tag-blue shadow-[inset_0_0_0_2px_hsl(var(--tag-blue))]" /> modifica avvenuta</span>
      <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-dashed border-tag-blue" /> modifica prevista</span>
      <span className="flex items-center gap-1.5"><span className="h-3 w-3 rotate-45 bg-foreground" /> elezioni</span>
      <span className="flex items-center gap-1.5"><span className="h-3 w-0.5 bg-negative" /> oggi</span>
      <span>Intensità della barra = livello del parametro</span>
    </div>
  )
}

// ============================================================================
// PeriodDigest — news-style summary of a range
// ============================================================================

function PeriodDigest({
  items,
  from,
  to,
  now,
  themeById,
  administration,
  onPreset,
  lastActivity,
}: {
  items: DigestItem[]
  from: number
  to: number
  now: number
  themeById: Record<string, TimelineTheme>
  administration?: TimelineAdministration
  onPreset?: (days: number) => void
  lastActivity?: DigestItem
}) {
  const days = Math.round((to - from) / DAY)
  const counts = {
    changes: items.filter((i) => i.kind === 'change').length,
    events: items.filter((i) => i.kind === 'event').length,
    starts: items.filter((i) => i.kind === 'start').length,
    members: items.filter((i) => i.kind === 'member').length,
  }
  const termProgress =
    administration && administration.termEnd
      ? (now - toMs(administration.termStart)) / (toMs(administration.termEnd) - toMs(administration.termStart))
      : null

  return (
    <aside className="w-full xl:w-80 shrink-0 rounded-lg border bg-card">
      <div className="border-b px-4 py-3 space-y-2">
        <div className="flex gap-1">
          {[7, 30, 365].map((d) => (
            <button
              key={d}
              onClick={() => onPreset?.(d)}
              className={cn(
                'rounded-md px-2 py-0.5 text-xs font-medium',
                days === d && Math.abs(to - now) < DAY ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'
              )}
            >
              {d === 7 ? 'Settimana' : d === 30 ? 'Mese' : 'Anno'}
            </button>
          ))}
        </div>
        <div className="text-sm font-semibold">
          {fmt(from, { day: 'numeric', month: 'short' })} – {fmt(to)}
        </div>
        {administration && termProgress !== null && (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>{administration.name}</span>
              <span>{Math.round(termProgress * 100)}% del mandato</span>
            </div>
            <div className="h-1.5 rounded-full bg-muted">
              <div className="h-full rounded-full bg-foreground" style={{ width: `${Math.min(100, termProgress * 100)}%` }} />
            </div>
          </div>
        )}
        <div className="text-xs text-muted-foreground">
          {counts.changes} modifiche · {counts.events} eventi · {counts.starts} nuove misure · {counts.members} cambi in giunta
        </div>
      </div>

      <div className="max-h-[520px] overflow-y-auto px-2 py-2">
        {items.length === 0 ? (
          <div className="px-2 py-6 text-center text-xs text-muted-foreground space-y-1">
            <div>Nessuna attività registrata in questo periodo.</div>
            {lastActivity && (
              <div>
                Ultima attività: <span className="font-medium text-foreground">{fmt(lastActivity.date)}</span> — {lastActivity.title}
              </div>
            )}
          </div>
        ) : (
          <ul className="space-y-0.5">
            {items.map((it) => {
              const theme = it.themeId ? themeById[it.themeId] : undefined
              return (
                <li key={it.id} className="rounded-md px-2 py-1.5 hover:bg-muted/50">
                  <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                    {theme ? (
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: `hsl(${THEME_HSL[theme.color]})` }} />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-foreground" />
                    )}
                    <span>{theme?.label ?? it.context}</span>
                    <span className="ml-auto normal-case tracking-normal tabular-nums">{fmt(it.date, { day: 'numeric', month: 'short', year: '2-digit' })}</span>
                  </div>
                  <div className={cn('text-xs', it.planned && 'text-muted-foreground italic')}>
                    {it.title}
                    {it.planned && <span className="ml-1 rounded border border-dashed px-1 text-[10px] not-italic">previsto</span>}
                  </div>
                  {theme && it.kind === 'change' && <div className="text-[11px] text-muted-foreground truncate">{it.context}</div>}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </aside>
  )
}
