'use client'

// An Entity's most relevant Initiatives on one line of time, on its overview.
// The Administrations are bands side by side; every root Category with a dot
// has a lane, the heaviest on top. A dot sits where its Initiative started
// or, with the switch on the end, where it ended or is due; its size
// is the Initiative's relevance, its color how it stands today. Pointing at a
// dot draws the Initiative's whole life along its lane and says what it is.
// Everything is placed in percent of the width, so nothing is measured.
import { useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/utils'
import type { DeliverySlip, DeliveryStanding } from '@/lib/domain/initiative-delivery'

export type InitiativesTimelineProps = {
  /** ISO date. */
  today: string
  /** The Entity's Administrations, oldest first. */
  terms: Array<{ key: string; start: string; end: string | null }>
  /** Most relevant first; the caller decides how many. */
  items: Array<{
    key: string
    title: string
    href: string
    tagline: string | null
    root: { key: string; title: string } | null
    /** 1–4; null when not judged yet. */
    relevance: number | null
    standing: DeliveryStanding
    firstNamedOn: string | null
    startedOn: string
    targetOn: string | null
    endedOn: string | null
    /** The first deadline known and how many times it moved. */
    slip: DeliverySlip
  }>
}

type Item = InitiativesTimelineProps['items'][number]

/** How many root Categories get a lane of their own; the rest share the last. */
const LANES = 8
const LANE = 20
/** The line of term years above the lanes, and of years below them. */
const HEAD = 18
const FOOT = 20
/** How many years past this one the line runs: room for what is due. */
const AHEAD = 5

const toYear = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return y + (m - 1) / 12 + (d - 1) / 365
}
const yearOf = (iso: string) => Number(iso.slice(0, 4))
/** "transport and infrastructure" → "Transport and infrastructure". */
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()

/** An Initiative nobody judged yet counts as one of level 2. */
const weight = (item: Item) => item.relevance ?? 2
/** 6, 9, 12 or 15 pixels, by level. */
const size = (item: Item) => 3 + weight(item) * 3

const MARK: Record<DeliveryStanding, string> = {
  delivered: 'bg-emerald-600 ring-2 ring-background',
  under_way: 'border-2 border-foreground/55 bg-background',
  overdue: 'border-2 border-dashed border-amber-500 bg-amber-100 ring-2 ring-background dark:bg-amber-950',
  dropped: '',
}

export function InitiativesTimeline({ today, terms, items }: InitiativesTimelineProps) {
  const t = useTranslations('initiatives')
  const format = useFormatter()
  const [mode, setMode] = useState<'start' | 'end'>('start')
  const [pointed, setPointed] = useState<string | null>(null)
  if (items.length === 0) return null

  // The line of time: from the first Administration (or the first start) to a few years ahead.
  const from = terms.length ? yearOf(terms[0].start) : Math.min(...items.map((i) => yearOf(i.startedOn)))
  const to = yearOf(today) + 1 + AHEAD
  const now = toYear(today)
  const pct = (year: number) => ((Math.min(to, Math.max(from, year)) - from) / (to - from)) * 100
  const at = (iso: string) => pct(toYear(iso))

  // Lanes: the root Categories that weigh most among the dots, then the rest together.
  const tally = new Map<string, { title: string; weight: number }>()
  for (const item of items) {
    if (!item.root) continue
    const lane = tally.get(item.root.key) ?? { title: item.root.title, weight: 0 }
    tally.set(item.root.key, { ...lane, weight: lane.weight + weight(item) })
  }
  const top = [...tally].sort((a, b) => b[1].weight - a[1].weight).slice(0, LANES)
  const laneOf = (item: Item) => {
    const lane = top.findIndex(([key]) => key === item.root?.key)
    return lane < 0 ? top.length : lane
  }
  const lanes = [
    ...top.map(([, lane]) => sentence(lane.title)),
    ...(items.some((item) => laneOf(item) === top.length) ? [t('timelineOtherAreas')] : []),
  ]
  const height = lanes.length * LANE
  const lineOf = (item: Item) => HEAD + laneOf(item) * LANE + LANE / 2

  const endOf = (item: Item) => item.endedOn ?? item.targetOn ?? today
  const placeOf = (item: Item) => at(mode === 'start' ? item.startedOn : endOf(item))

  const years: number[] = []
  for (let year = Math.ceil(from / 5) * 5; year < to; year += 5) years.push(year)

  const shown = items.find((item) => item.key === pointed)
  const month = (iso: string) => format.dateTime(new Date(iso), { year: 'numeric', month: 'short', timeZone: 'UTC' })
  const STANDING: Record<DeliveryStanding, string> = {
    delivered: t('delivered'),
    under_way: t('timelineUnderWay'),
    overdue: t('timelineOverdue'),
    dropped: t('dropped'),
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <h4 className="text-sm font-semibold">{t(mode === 'start' ? 'timelineByStart' : 'timelineByEnd')}</h4>
        <div className="flex flex-wrap items-center gap-x-4 text-xs text-muted-foreground">
          <span className="flex overflow-hidden rounded border text-foreground">
            {(['start', 'end'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={m === mode}
                onClick={() => setMode(m)}
                className={cn('px-2 py-0.5', m === mode ? 'bg-foreground text-background' : 'hover:bg-muted')}
              >
                {t(m === 'start' ? 'timelineStart' : 'timelineEnd')}
              </button>
            ))}
          </span>
          {(['delivered', 'under_way', 'overdue'] as const).map((standing) => (
            <span key={standing}>
              <span aria-hidden className={cn('mr-1.5 inline-block h-2 w-2 rounded-full ring-0', MARK[standing], standing !== 'delivered' && 'border-[1.5px]')} />
              {STANDING[standing].toLowerCase()}
            </span>
          ))}
          <span>× {STANDING.dropped.toLowerCase()}</span>
        </div>
      </div>

      <div className="relative text-xs leading-4" style={{ height: HEAD + height + FOOT }}>
        {/* Administrations: every other one shaded, its years on top. */}
        {terms.map((term, n) => {
          const left = at(term.start)
          const right = term.end ? at(term.end) : pct(now)
          return (
            <div
              key={term.key}
              className={cn('absolute top-0 border-l border-foreground/20', n % 2 === 0 && 'bg-muted/50')}
              style={{ left: `${left}%`, width: `${right - left}%`, height: HEAD + height }}
            >
              <span className="block truncate pl-1 tabular-nums text-muted-foreground">
                {term.start.slice(0, 4)}–{term.end?.slice(2, 4)}
              </span>
            </div>
          )
        })}

        {lanes.map((lane, n) => (
          <div key={lane} aria-hidden>
            <span className="absolute inset-x-0 h-px bg-foreground/15" style={{ top: HEAD + n * LANE + LANE / 2 }} />
            <span
              className="absolute left-1 rounded bg-background/80 px-0.5 text-[11px] leading-3 text-muted-foreground"
              style={{ top: HEAD + n * LANE + LANE / 2 - 6 }}
            >
              {lane}
            </span>
          </div>
        ))}

        <div aria-hidden className="absolute inset-x-0 h-px bg-border" style={{ top: HEAD + height }} />
        <div aria-hidden className="absolute top-0 w-px bg-foreground/70" style={{ left: `${pct(now)}%`, height: HEAD + height + 4 }} />
        {years.map((year) =>
          Math.abs(pct(year + 0.5) - pct(now)) < 4 ? null : (
            <span
              key={year}
              className="absolute -translate-x-1/2 tabular-nums text-muted-foreground"
              style={{ left: `${pct(year + 0.5)}%`, top: HEAD + height + 4 }}
            >
              {year}
            </span>
          )
        )}
        <span className="absolute -translate-x-1/2 font-semibold" style={{ left: `${pct(now)}%`, top: HEAD + height + 4 }}>
          {t('timelineToday')}
        </span>

        {shown && <Life item={shown} top={lineOf(shown)} today={today} at={at} />}

        {/* Small dots last, so a big one never hides them. */}
        {[...items].reverse().map((item) => (
          <Link
            key={item.key}
            href={item.href}
            aria-label={item.title}
            onMouseEnter={() => setPointed(item.key)}
            onMouseLeave={() => setPointed(null)}
            onFocus={() => setPointed(item.key)}
            onBlur={() => setPointed(null)}
            className={cn(
              'absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full outline-offset-2 transition-[left,opacity] duration-500 hover:z-10',
              MARK[item.standing],
              shown && shown !== item && 'opacity-25'
            )}
            style={{ left: `${placeOf(item)}%`, top: lineOf(item), width: size(item), height: size(item) }}
          >
            {item.standing === 'dropped' && (
              <span className="text-sm font-semibold leading-none text-muted-foreground">×</span>
            )}
          </Link>
        ))}

        {shown && (
          <div
            role="tooltip"
            className="pointer-events-none absolute z-20 w-72 space-y-1.5 rounded-md border bg-background p-3 shadow-lg"
            style={{ left: `clamp(0px, calc(${placeOf(shown)}% - 1rem), calc(100% - 18rem))`, top: lineOf(shown) + 14 }}
          >
            {shown.root && <div className="text-[11px] text-muted-foreground">{sentence(shown.root.title)}</div>}
            <div className="text-sm font-semibold leading-5">{shown.title}</div>
            {shown.tagline && <p className="text-muted-foreground">{shown.tagline}</p>}
            <div className={cn(shown.standing === 'overdue' && 'text-amber-600')}>{STANDING[shown.standing]}</div>
            <div className="text-muted-foreground">
              <div>{t('startedOn', { date: month(shown.startedOn) })}</div>
              {shown.targetOn && <div>{t('dueOn', { date: month(shown.targetOn) })}</div>}
              {shown.slip.moves > 0 && (
                <div>
                  {[
                    shown.slip.firstDeadline &&
                      shown.slip.firstDeadline !== shown.targetOn &&
                      t('firstPromised', { date: month(shown.slip.firstDeadline) }),
                    t('moved', { moves: shown.slip.moves }),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </div>
              )}
              {shown.endedOn && <div>{t('endedOn', { date: month(shown.endedOn) })}</div>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * An Initiative's life along its lane: dashed from the day it was first
 * named, solid from its start to its end (or to today), faint up to the
 * deadline while it is open. The years are written on the top line.
 */
function Life({ item, top, today, at }: { item: Item; top: number; today: string; at: (iso: string) => number }) {
  const t = useTranslations('initiatives')
  const start = at(item.startedOn)
  const end = at(item.endedOn ?? today)
  const due = item.targetOn ? at(item.targetOn) : null
  const named = item.firstNamedOn && item.firstNamedOn < item.startedOn ? at(item.firstNamedOn) : null
  const label = 'absolute top-0 -translate-x-1/2 whitespace-nowrap rounded bg-background/90 px-1 text-[11px] tabular-nums'
  const tick = 'absolute h-3 -translate-y-1/2'
  /** Two labels closer than this, in percent of the width, would overlap. */
  const apart = (a: number, b: number) => Math.abs(a - b) > 9
  const ended =
    item.standing === 'delivered' && item.endedOn
      ? t('timelineDelivered', { year: yearOf(item.endedOn) })
      : item.standing === 'dropped' && item.endedOn
        ? t('timelineDropped', { year: yearOf(item.endedOn) })
        : null
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {named !== null && (
        <span className="absolute border-t border-dashed border-foreground/50" style={{ left: `${named}%`, width: `${start - named}%`, top }} />
      )}
      <span className="absolute h-0.5 -translate-y-1/2 bg-foreground/70" style={{ left: `${start}%`, width: `${Math.max(0, end - start)}%`, top }} />
      {!item.endedOn && due !== null && due > end && (
        <span className="absolute h-0.5 -translate-y-1/2 bg-foreground/25" style={{ left: `${end}%`, width: `${due - end}%`, top }} />
      )}
      <span className={cn(tick, 'w-px bg-foreground')} style={{ left: `${start}%`, top }} />
      <span className={cn(tick, 'w-px bg-foreground')} style={{ left: `${end}%`, top }} />
      {due !== null && <span className={cn(tick, 'w-0.5 bg-amber-500')} style={{ left: `${due}%`, top }} />}
      <span className={label} style={{ left: `${start}%` }}>
        {t('timelineStarted', { year: yearOf(item.startedOn) })}
      </span>
      {ended && apart(end, start) && (
        <span className={label} style={{ left: `${end}%` }}>
          {ended}
        </span>
      )}
      {due !== null && item.targetOn && apart(due, start) && (!ended || apart(due, end)) && (
        <span className={cn(label, 'text-amber-600')} style={{ left: `${due}%` }}>
          {t('timelineDue', { year: yearOf(item.targetOn) })}
        </span>
      )}
    </div>
  )
}
