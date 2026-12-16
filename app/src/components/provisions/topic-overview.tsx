import { CalendarClock, Users, Coins, Gauge } from 'lucide-react'
import { cn } from '@/lib/cn'

// ============================================================================
// Topic overview — first view of "what matters" on a topic in an entity
// ----------------------------------------------------------------------------
// Two candidate presentations over the same data:
// - TopicFrontPage: problem → response. A one-line state of the topic, then
//   measures in three tense slots (in vigore / in arrivo / concluse), ranked
//   by impact = reach × depth. One hero card + compact rows per slot.
// - TopicImpactMap: every measure placed by depth (x) and reach (y), bubble
//   size = money involved, style = tense.
//
// Heterogeneous measures (regulations, funds, programmes, 10-year plans) are
// compared only on shared dimensions: reach, depth, tense, confidence.
// Unknowns are shown as unknown, never filled in.
// ============================================================================

export type Tense = 'active' | 'planned' | 'ended'
export type Confidence = 'high' | 'medium' | 'low' | 'none'

export type TopicMeasure = {
  id: string
  title: string
  shortTitle?: string // used where space is tight (impact map labels)
  tense: Tense
  oneLiner: string // what it does for people, plain language
  explanation?: string // simplified cards: one sentence with the key number in context
  forWhom?: string // simplified cards: who it is for, very short
  figure: { value: string; label: string } // the single standout number
  reach: 1 | 2 | 3 | 4 | 5 // how many people it touches
  depth: 1 | 2 | 3 | 4 | 5 // how much it changes life for those touched
  period: string // e.g. "dal 2020", "2024 → 2034", "2012 – 2020"
  budgetEur?: number | null // money involved; null = no direct spending (e.g. regulation)
  verdict: {
    tone: 'positive' | 'mixed' | 'negative' | 'unknown'
    label: string // e.g. "Dati assenti", "Primo bando debole"
    confidence: Confidence
  }
  href?: string
}

export type TopicState = {
  topic: string // e.g. "Casa"
  entity: string // e.g. "Milano"
  headline: string // e.g. "Affitti +6,8% · salari +4,2%"
  headlineContext: string // e.g. "2024, nuovi contratti · Politecnico OCA"
  takeaway: string // e.g. "Il divario si allarga"
  takeawayTone: 'positive' | 'negative' | 'neutral'
  background: Array<{ label: string; tone?: 'negative' | 'neutral' }>
}

export interface TopicOverviewProps {
  state: TopicState
  measures: TopicMeasure[]
  totalMeasures?: number // shown in the "see all" link
}

const impact = (m: TopicMeasure) => m.reach * m.depth

const TENSES: Array<{ id: Tense; label: string; empty: string }> = [
  { id: 'active', label: 'In vigore', empty: 'Nessuna misura attiva' },
  { id: 'planned', label: 'In arrivo', empty: 'Nessuna misura annunciata' },
  { id: 'ended', label: 'Concluse', empty: 'Nessuna misura conclusa' },
]

const TONE_CLASS: Record<TopicMeasure['verdict']['tone'], string> = {
  positive: 'bg-positive/15 text-positive',
  mixed: 'bg-warning/15 text-warning',
  negative: 'bg-negative/15 text-negative',
  unknown: 'bg-muted text-muted-foreground',
}

const CONFIDENCE_LABEL: Record<Confidence, string> = {
  high: 'confidenza alta',
  medium: 'confidenza media',
  low: 'confidenza bassa',
  none: 'nessun dato',
}

// ============================================================================
// Shared bits
// ============================================================================

function Dots({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex items-center gap-1.5" title={`${label}: ${value}/5`}>
      <div className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={cn('h-1.5 w-1.5 rounded-full', i <= value ? 'bg-foreground' : 'bg-border')} />
        ))}
      </div>
      <span className="text-[10px] text-muted-foreground">{label}</span>
    </div>
  )
}

function Verdict({ verdict }: { verdict: TopicMeasure['verdict'] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
      <span className={cn('rounded px-1.5 py-0.5 font-medium', TONE_CLASS[verdict.tone])}>{verdict.label}</span>
      {verdict.tone !== 'unknown' && <span className="text-muted-foreground">{CONFIDENCE_LABEL[verdict.confidence]}</span>}
    </div>
  )
}

function TopicHeader({ state, compact = false }: { state: TopicState; compact?: boolean }) {
  return (
    <div className={cn('space-y-2', compact ? 'px-4 pt-4' : 'px-6 pt-6')}>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {state.topic} a {state.entity}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className={cn('font-semibold tracking-tight', compact ? 'text-lg' : 'text-2xl')}>{state.headline}</span>
        <span
          className={cn(
            'text-sm font-medium',
            state.takeawayTone === 'negative' && 'text-negative',
            state.takeawayTone === 'positive' && 'text-positive'
          )}
        >
          {state.takeaway}
        </span>
      </div>
      <div className="text-xs text-muted-foreground">{state.headlineContext}</div>
      {state.background.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
          <span className="text-muted-foreground">Sullo sfondo:</span>
          {state.background.map((b) => (
            <span
              key={b.label}
              className={cn('rounded-full border px-2 py-0.5', b.tone === 'negative' ? 'border-negative/40 text-negative' : 'text-foreground')}
            >
              {b.label}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

// ============================================================================
// A + D: Front page (problem → response, three tense slots)
// ============================================================================

function HeroCard({ m }: { m: TopicMeasure }) {
  return (
    <a
      href={m.href ?? '#'}
      className={cn(
        'group block rounded-lg border bg-card p-4 transition-shadow hover:shadow-md',
        m.tense === 'planned' && 'border-dashed',
        m.tense === 'ended' && 'bg-muted/40'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold leading-snug group-hover:underline">{m.title}</h3>
        <span className="shrink-0 text-[11px] text-muted-foreground">{m.period}</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{m.oneLiner}</p>
      <div className="mt-3">
        <div className={cn('text-3xl font-semibold tracking-tight', m.tense === 'ended' && 'text-muted-foreground')}>{m.figure.value}</div>
        <div className="text-xs text-muted-foreground">{m.figure.label}</div>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        <Dots value={m.reach} label="portata" />
        <Dots value={m.depth} label="profondità" />
      </div>
      <div className="mt-3 border-t pt-2">
        <Verdict verdict={m.verdict} />
      </div>
    </a>
  )
}

function CompactRow({ m }: { m: TopicMeasure }) {
  return (
    <a href={m.href ?? '#'} className="group flex items-center gap-3 rounded-md px-2 py-2 hover:bg-muted/60">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium group-hover:underline">{m.title}</div>
        <div className="truncate text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">{m.figure.value}</span> {m.figure.label}
        </div>
      </div>
      <span
        className={cn('h-2 w-2 shrink-0 rounded-full', {
          'bg-positive': m.verdict.tone === 'positive',
          'bg-warning': m.verdict.tone === 'mixed',
          'bg-negative': m.verdict.tone === 'negative',
          'border border-muted-foreground': m.verdict.tone === 'unknown',
        })}
        title={m.verdict.label}
      />
    </a>
  )
}

export function TopicFrontPage({ state, measures, totalMeasures }: TopicOverviewProps) {
  return (
    <section className="rounded-xl border bg-background">
      <TopicHeader state={state} />
      <div className="grid gap-6 px-6 py-6 md:grid-cols-3">
        {TENSES.map((t) => {
          const items = measures.filter((m) => m.tense === t.id).sort((a, b) => impact(b) - impact(a))
          const [hero, ...rest] = items
          return (
            <div key={t.id} className="space-y-2">
              <div className="flex items-baseline justify-between">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t.label}</h2>
                {items.length > 0 && <span className="text-[11px] text-muted-foreground">{items.length}</span>}
              </div>
              {hero ? <HeroCard m={hero} /> : <div className="rounded-lg border border-dashed p-4 text-xs text-muted-foreground">{t.empty}</div>}
              {rest.slice(0, 2).map((m) => (
                <CompactRow key={m.id} m={m} />
              ))}
            </div>
          )
        })}
      </div>
      <div className="flex items-center justify-between border-t px-6 py-3 text-sm">
        <a href="#" className="font-medium hover:underline">
          Tutte le {totalMeasures ?? measures.length} misure →
        </a>
        <span className="text-xs text-muted-foreground">Ordinate per impatto = portata × profondità</span>
      </div>
    </section>
  )
}

// ============================================================================
// B: Impact map (depth × reach, size = money, style = tense)
// ============================================================================

const W = 560
const H = 420
const PAD = { l: 44, r: 16, t: 16, b: 40 }

function radiusFor(budget: number | null | undefined, maxBudget: number) {
  if (!budget) return 7
  // Area ∝ budget, clamped so small budgets stay visible
  return Math.max(9, Math.sqrt(budget / maxBudget) * 46)
}

export function TopicImpactMap({ state, measures }: TopicOverviewProps) {
  const maxBudget = Math.max(1, ...measures.map((m) => m.budgetEur ?? 0))
  const sx = (v: number) => PAD.l + ((v - 0.5) / 5) * (W - PAD.l - PAD.r)
  const sy = (v: number) => H - PAD.b - ((v - 0.5) / 5) * (H - PAD.t - PAD.b)

  // Spread measures that share a grid cell around the cell centre
  const byCell = new Map<string, TopicMeasure[]>()
  for (const m of measures) {
    const k = `${m.depth}-${m.reach}`
    byCell.set(k, [...(byCell.get(k) ?? []), m])
  }
  const pos = new Map<string, { x: number; y: number }>()
  for (const group of byCell.values()) {
    group.forEach((m, i) => {
      const angle = (i / group.length) * Math.PI * 2 - Math.PI / 2
      const spread = group.length > 1 ? 22 : 0
      pos.set(m.id, { x: sx(m.depth) + Math.cos(angle) * spread, y: sy(m.reach) + Math.sin(angle) * spread })
    })
  }

  // Alternate labels above/below along each reach row to avoid collisions
  const labelAbove = new Set<string>()
  for (let r = 1; r <= 5; r++) {
    measures
      .filter((m) => m.reach === r)
      .sort((a, b) => pos.get(a.id)!.x - pos.get(b.id)!.x)
      .forEach((m, i) => i % 2 === 1 && labelAbove.add(m.id))
  }

  const sorted = [...measures].sort((a, b) => (b.budgetEur ?? 0) - (a.budgetEur ?? 0)) // big bubbles below

  return (
    <section className="rounded-xl border bg-background">
      <TopicHeader state={state} compact />
      <div className="px-4 py-4">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Mappa dell'impatto: ${state.topic}`}>
          {/* Quadrant tint: top-right = broad and deep */}
          <rect x={sx(3)} y={PAD.t} width={W - PAD.r - sx(3)} height={sy(3) - PAD.t} className="fill-muted/60" />
          <text x={W - PAD.r - 6} y={PAD.t + 14} textAnchor="end" className="fill-muted-foreground text-[10px]">
            ampie e profonde
          </text>
          <text x={PAD.l + 6} y={H - PAD.b - 6} className="fill-muted-foreground text-[10px]">
            mirate e marginali
          </text>
          {/* Grid */}
          {[1, 2, 3, 4, 5].map((v) => (
            <g key={v}>
              <line x1={sx(v)} x2={sx(v)} y1={PAD.t} y2={H - PAD.b} className="stroke-border" strokeDasharray="2 4" />
              <line x1={PAD.l} x2={W - PAD.r} y1={sy(v)} y2={sy(v)} className="stroke-border" strokeDasharray="2 4" />
            </g>
          ))}
          <text x={(PAD.l + W - PAD.r) / 2} y={H - 8} textAnchor="middle" className="fill-muted-foreground text-[11px]">
            Profondità → quanto cambia la vita di chi è toccato
          </text>
          <text x={14} y={(PAD.t + H - PAD.b) / 2} textAnchor="middle" transform={`rotate(-90 14 ${(PAD.t + H - PAD.b) / 2})`} className="fill-muted-foreground text-[11px]">
            Portata → quante persone
          </text>
          {/* Bubbles */}
          {sorted.map((m) => {
            const p = pos.get(m.id)!
            const r = radiusFor(m.budgetEur, maxBudget)
            return (
              <a key={m.id} href={m.href ?? '#'}>
                <title>{`${m.title} — ${m.figure.value} ${m.figure.label}`}</title>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={r}
                  className={cn(
                    m.tense === 'active' && 'fill-tag-orange/70 stroke-tag-orange',
                    m.tense === 'planned' && 'fill-tag-orange/10 stroke-tag-orange',
                    m.tense === 'ended' && 'fill-muted-foreground/20 stroke-muted-foreground/60'
                  )}
                  strokeWidth={1.5}
                  strokeDasharray={m.tense === 'planned' ? '4 3' : undefined}
                />
              </a>
            )
          })}
          {/* Labels on top */}
          {sorted.map((m) => {
            const p = pos.get(m.id)!
            const r = radiusFor(m.budgetEur, maxBudget)
            return (
              <text
                key={m.id}
                x={p.x}
                y={labelAbove.has(m.id) ? p.y - r - 5 : p.y + r + 11}
                textAnchor="middle"
                className={cn('pointer-events-none text-[10px] font-medium', m.tense === 'ended' ? 'fill-muted-foreground' : 'fill-foreground')}
                style={{ paintOrder: 'stroke', stroke: 'hsl(var(--background))', strokeWidth: 3 }}
              >
                {m.shortTitle ?? m.title}
              </text>
            )
          })}
        </svg>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border border-tag-orange bg-tag-orange/70" /> in vigore</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border border-dashed border-tag-orange bg-tag-orange/10" /> in arrivo</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border border-muted-foreground/60 bg-muted-foreground/20" /> conclusa</span>
          <span>Dimensione = risorse impegnate (puntino = nessuna spesa diretta)</span>
        </div>
      </div>
    </section>
  )
}

// ============================================================================
// Simplified: one sequence of uniform cards, colour = relevance
// ----------------------------------------------------------------------------
// Every card has the same anatomy: title, one sentence, four indicators in a
// fixed order (stato, per chi, risorse, efficacia). Cards are sorted by
// relevance (reach × depth) and tinted on a single-hue ramp so colour never
// reads as a verdict. Status is an indicator, not a column.
// ============================================================================

type Tier = 'high' | 'medium' | 'low'

function tierFor(m: TopicMeasure): Tier {
  const score = impact(m)
  if (score >= 12) return 'high'
  if (score >= 8) return 'medium'
  return 'low'
}

const TIER_CARD: Record<Tier, string> = {
  high: 'bg-tag-orange text-white border-transparent',
  medium: 'bg-tag-orange/15 border-tag-orange/30',
  low: 'bg-card',
}

const TIER_MUTED: Record<Tier, string> = {
  high: 'text-white/80',
  medium: 'text-foreground/70',
  low: 'text-muted-foreground',
}

const TENSE_LABEL: Record<Tense, string> = {
  active: 'In vigore',
  planned: 'In arrivo',
  ended: 'Conclusa',
}

function formatEur(v: number | null | undefined) {
  if (!v) return 'Nessuna spesa diretta'
  if (v >= 1e9) return `~${(v / 1e9).toLocaleString('it-IT', { maximumFractionDigits: 1 })} mld €`
  if (v >= 1e6) return `${(v / 1e6).toLocaleString('it-IT', { maximumFractionDigits: 1 })} mln €`
  return `${v.toLocaleString('it-IT')} €`
}

const VERDICT_DOT: Record<TopicMeasure['verdict']['tone'], string> = {
  positive: 'bg-positive',
  mixed: 'bg-warning',
  negative: 'bg-negative',
  unknown: 'border border-current opacity-60',
}

function Indicator({ icon: Icon, children, muted }: { icon: typeof Users; children: React.ReactNode; muted: string }) {
  return (
    <li className="flex items-center gap-2 text-xs">
      <Icon className={cn('h-3.5 w-3.5 shrink-0', muted)} />
      <span className="truncate">{children}</span>
    </li>
  )
}

function SimpleCard({ m }: { m: TopicMeasure }) {
  const tier = tierFor(m)
  const muted = TIER_MUTED[tier]
  return (
    <a
      href={m.href ?? '#'}
      className={cn(
        'group flex flex-col rounded-xl border p-5 transition-transform hover:-translate-y-0.5 hover:shadow-md',
        TIER_CARD[tier],
        m.tense === 'ended' && 'opacity-80'
      )}
    >
      <h3 className="text-base font-semibold leading-snug group-hover:underline">{m.title}</h3>
      <p className={cn('mt-1.5 text-sm leading-relaxed', muted)}>{m.explanation ?? m.oneLiner}</p>
      <ul className={cn('mt-4 space-y-1.5 border-t pt-3', tier === 'high' ? 'border-white/25' : 'border-foreground/10')}>
        <Indicator icon={CalendarClock} muted={muted}>
          <span className="font-medium">{TENSE_LABEL[m.tense]}</span> <span className={muted}>· {m.period}</span>
        </Indicator>
        <Indicator icon={Users} muted={muted}>{m.forWhom ?? '—'}</Indicator>
        <Indicator icon={Coins} muted={muted}>{formatEur(m.budgetEur)}</Indicator>
        <Indicator icon={Gauge} muted={muted}>
          <span className="inline-flex items-center gap-1.5">
            <span className={cn('h-2 w-2 rounded-full', VERDICT_DOT[m.verdict.tone])} />
            {m.verdict.label}
          </span>
        </Indicator>
      </ul>
    </a>
  )
}

export function TopicCards({ state, measures, totalMeasures, limit = 6 }: TopicOverviewProps & { limit?: number }) {
  const sorted = [...measures].sort((a, b) => impact(b) - impact(a)).slice(0, limit)
  return (
    <section className="space-y-5">
      <div className="space-y-1">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {state.topic} a {state.entity}
        </div>
        <p className="text-sm">
          <span className="font-semibold">{state.headline}</span>{' '}
          <span className={cn(state.takeawayTone === 'negative' && 'text-negative', state.takeawayTone === 'positive' && 'text-positive')}>
            — {state.takeaway.toLowerCase()}
          </span>
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((m) => (
          <SimpleCard key={m.id} m={m} />
        ))}
      </div>
      <div className="flex items-center justify-between text-sm">
        <a href="#" className="font-medium hover:underline">
          Tutte le {totalMeasures ?? measures.length} misure →
        </a>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          Rilevanza
          <span className="h-3 w-5 rounded-sm bg-tag-orange" />
          <span className="h-3 w-5 rounded-sm bg-tag-orange/15 border border-tag-orange/30" />
          <span className="h-3 w-5 rounded-sm border bg-card" />
        </span>
      </div>
    </section>
  )
}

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

export type TopicPalette = {
  name: string
  high: TierStyle
  medium: TierStyle
  low: TierStyle
}

export const TOPIC_PALETTES: TopicPalette[] = [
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
  palette = TOPIC_PALETTES[0],
}: TopicOverviewProps & { limit?: number; palette?: TopicPalette }) {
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
      <div className="space-y-1">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {state.topic} a {state.entity}
        </div>
        <p className="text-sm">
          <span className="font-semibold">{state.headline}</span>{' '}
          <span className={cn(state.takeawayTone === 'negative' && 'text-negative', state.takeawayTone === 'positive' && 'text-positive')}>
            — {state.takeaway.toLowerCase()}
          </span>
        </p>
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
