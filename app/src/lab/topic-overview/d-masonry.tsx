export const idea =
  'The cards of C as free-height masonry tiles with an impact score (1–10), higher tiers get more room; tried in several palettes.'
import { useState } from 'react'
import { CalendarClock, Users, Coins, Gauge } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { TopicMeasure, TopicOverviewProps } from './data'
import { formatEur, impact, TENSE_LABEL, tierFor, TopicLine, VERDICT_DOT, type Tier } from './shared'

// ============================================================================
// Masonry: simplified cards + impact number + palette experiments
// ----------------------------------------------------------------------------
// Same card anatomy as TopicCards, plus an impact score (reach × depth mapped
// to 1-10, same scale as the provision console's ScoreWidget). Tiles have free
// height; higher tiers get more room. Columns are filled round-robin so the
// ranking still reads left → right, top → bottom (CSS `columns` would read
// top → bottom per column and scramble the order).
// ============================================================================

type TierStyle = { bg: string; fg: string; muted: string; rule: string; border: string }

type TopicPalette = {
  name: string
  high: TierStyle
  medium: TierStyle
  low: TierStyle
}

const TOPIC_PALETTES: TopicPalette[] = [
  {
    name: 'Salvia',
    high: { bg: '#2F5D50', fg: '#FFFFFF', muted: 'rgba(255,255,255,.78)', rule: 'rgba(255,255,255,.22)', border: 'transparent' },
    medium: { bg: '#DCEAE2', fg: '#1E3A32', muted: '#46645B', rule: 'rgba(30,58,50,.15)', border: 'transparent' },
    low: { bg: '#F5F8F6', fg: '#1E3A32', muted: '#5F7A72', rule: 'rgba(30,58,50,.12)', border: '#E3ECE7' },
  },
  {
    name: 'Inchiostro e sabbia',
    high: { bg: '#1F2A44', fg: '#FFFFFF', muted: 'rgba(255,255,255,.75)', rule: 'rgba(255,255,255,.2)', border: 'transparent' },
    medium: { bg: '#EFE7D7', fg: '#2A2A2A', muted: '#6B6150', rule: 'rgba(42,42,42,.12)', border: 'transparent' },
    low: { bg: '#FBF9F4', fg: '#2A2A2A', muted: '#7A7264', rule: 'rgba(42,42,42,.1)', border: '#EEE8DC' },
  },
  {
    name: 'Oceano',
    high: { bg: '#0E5E6F', fg: '#FFFFFF', muted: 'rgba(255,255,255,.78)', rule: 'rgba(255,255,255,.22)', border: 'transparent' },
    medium: { bg: '#D4ECEF', fg: '#0B3C47', muted: '#3D6A74', rule: 'rgba(11,60,71,.14)', border: 'transparent' },
    low: { bg: '#F3F9FA', fg: '#0B3C47', muted: '#5A7F87', rule: 'rgba(11,60,71,.1)', border: '#E0EEF1' },
  },
  {
    name: 'Lavanda',
    high: { bg: '#5B4B8A', fg: '#FFFFFF', muted: 'rgba(255,255,255,.78)', rule: 'rgba(255,255,255,.22)', border: 'transparent' },
    medium: { bg: '#E7E2F5', fg: '#2E2550', muted: '#5D5480', rule: 'rgba(46,37,80,.14)', border: 'transparent' },
    low: { bg: '#F8F7FC', fg: '#2E2550', muted: '#6E678C', rule: 'rgba(46,37,80,.1)', border: '#ECE9F6' },
  },
  {
    name: 'Terracotta',
    high: { bg: '#C8643B', fg: '#FFFFFF', muted: 'rgba(255,255,255,.82)', rule: 'rgba(255,255,255,.25)', border: 'transparent' },
    medium: { bg: '#F6DFD3', fg: '#4A2414', muted: '#7D5443', rule: 'rgba(74,36,20,.14)', border: 'transparent' },
    low: { bg: '#FDF7F3', fg: '#4A2414', muted: '#8A6A5C', rule: 'rgba(74,36,20,.1)', border: '#F3E6DE' },
  },
]

const impactScore = (m: TopicMeasure) => Math.max(1, Math.round(impact(m) / 2.5)) // 1-25 → 1-10

const TIER_SIZE: Record<Tier, { pad: string; title: string; text: string; score: string }> = {
  high: { pad: 'p-6', title: 'text-xl', text: 'text-[15px]', score: 'text-5xl' },
  medium: { pad: 'p-5', title: 'text-base', text: 'text-sm', score: 'text-4xl' },
  low: { pad: 'p-4', title: 'text-sm', text: 'text-[13px]', score: 'text-3xl' },
}

function MasonryCard({ m, palette }: { m: TopicMeasure; palette: TopicPalette }) {
  const tier = tierFor(m)
  const c = palette[tier]
  const size = TIER_SIZE[tier]
  return (
    <a
      href={m.href ?? '#'}
      className={cn('group block rounded-2xl border transition-transform hover:-translate-y-0.5 hover:shadow-lg', size.pad)}
      style={{ background: c.bg, color: c.fg, borderColor: c.border, opacity: m.tense === 'ended' ? 0.82 : 1 }}
    >
      <div className="flex items-start justify-between gap-4">
        <h3 className={cn('font-semibold leading-snug group-hover:underline', size.title)}>{m.title}</h3>
        <div className="shrink-0 text-right leading-none">
          <div className={cn('font-semibold tabular-nums tracking-tight', size.score)}>{impactScore(m)}</div>
          <div className="mt-1 text-[10px] uppercase tracking-wider" style={{ color: c.muted }}>
            impatto
          </div>
        </div>
      </div>
      <p className={cn('mt-2 leading-relaxed', size.text)} style={{ color: c.muted }}>
        {m.explanation ?? m.oneLiner}
      </p>
      <ul className="mt-4 space-y-1.5 border-t pt-3 text-xs" style={{ borderColor: c.rule }}>
        <li className="flex items-center gap-2">
          <CalendarClock className="h-3.5 w-3.5 shrink-0" style={{ color: c.muted }} />
          <span>
            <span className="font-medium">{TENSE_LABEL[m.tense]}</span> <span style={{ color: c.muted }}>· {m.period}</span>
          </span>
        </li>
        <li className="flex items-center gap-2">
          <Users className="h-3.5 w-3.5 shrink-0" style={{ color: c.muted }} />
          <span>{m.forWhom ?? '—'}</span>
        </li>
        <li className="flex items-center gap-2">
          <Coins className="h-3.5 w-3.5 shrink-0" style={{ color: c.muted }} />
          <span>{formatEur(m.budgetEur)}</span>
        </li>
        <li className="flex items-center gap-2">
          <Gauge className="h-3.5 w-3.5 shrink-0" style={{ color: c.muted }} />
          <span className="inline-flex items-center gap-1.5">
            <span className={cn('h-2 w-2 rounded-full ring-2 ring-white/70', VERDICT_DOT[m.verdict.tone])} />
            {m.verdict.label}
          </span>
        </li>
      </ul>
    </a>
  )
}

function roundRobin<T>(items: T[], n: number): T[][] {
  const cols: T[][] = Array.from({ length: n }, () => [])
  items.forEach((it, i) => cols[i % n].push(it))
  return cols
}

export function TopicMasonry({
  state,
  measures,
  totalMeasures,
  limit = 9,
}: TopicOverviewProps & { limit?: number }) {
  const [palette, setPalette] = useState(TOPIC_PALETTES[0])
  const sorted = [...measures].sort((a, b) => impact(b) - impact(a)).slice(0, limit)
  const grid = (n: number) => (
    <div className="flex items-start gap-4">
      {roundRobin(sorted, n).map((col, i) => (
        <div key={i} className="flex min-w-0 flex-1 flex-col gap-4">
          {col.map((m) => (
            <MasonryCard key={m.id} m={m} palette={palette} />
          ))}
        </div>
      ))}
    </div>
  )
  return (
    <section className="space-y-5">
      <TopicLine state={state} />
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-muted-foreground">Palette:</span>
        {TOPIC_PALETTES.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => setPalette(p)}
            className={cn('flex items-center gap-1.5 rounded-full border px-2 py-0.5', p === palette && 'border-foreground font-medium')}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.high.bg }} />
            {p.name}
          </button>
        ))}
      </div>
      <div className="sm:hidden">{grid(1)}</div>
      <div className="hidden sm:block lg:hidden">{grid(2)}</div>
      <div className="hidden lg:block">{grid(3)}</div>
      <div className="flex items-center justify-between text-sm">
        <a href="#" className="font-medium hover:underline">
          Tutte le {totalMeasures ?? measures.length} misure →
        </a>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          Impatto = quante persone × quanto cambia la loro vita (1–10)
          {(['high', 'medium', 'low'] as Tier[]).map((t) => (
            <span key={t} className="h-3 w-5 rounded-sm border" style={{ background: palette[t].bg, borderColor: palette[t].border }} />
          ))}
        </span>
      </div>
    </section>
  )
}
