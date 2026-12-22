export const idea = 'The Provisions console becomes the whole page: every section a dense dark panel with the same title bar, two to a row.'

import type { ReactNode } from 'react'
import { ProvisionsSection } from '@/components/provisions/provisions-section'
import { MarkdownContent } from '@/components/custom-ui/markdown-content'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/cn'
import { totalOf, type EntityPage, type Section, type SectionId } from './data'
import { usePage } from './frame'
import { Avatar, FOCUS, Missing, statsOf, useSectionNav } from './shared'

// The Provisions section's own values (provisions-section.tsx), its ground one step darker.
const MONO = '"Geist Mono", "JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace'
const C = { ground: '#0a0a0a', panel: '#131313', line: '#272727', strong: '#f1f1f1', text: '#c6c6c6', dim: '#8a8a8a', faint: '#404040' }
const PARTY = ['#e58bb4', '#8fb0ea', '#79c9d6', '#8fd0a8', '#e8b27d', '#b79ae0']

function Panel({ title, count, action, wide, children }: { title: string; count?: ReactNode; action?: Section['action']; wide?: boolean; children: ReactNode }) {
  return (
    <div className={cn('flex h-full min-w-0 flex-col overflow-hidden rounded-lg', wide && 'lg:col-span-2')} style={{ background: C.panel, border: `1px solid ${C.line}` }}>
      <div className="flex h-10 shrink-0 items-center justify-between gap-3 px-3 text-[13px]" style={{ borderBottom: `1px solid ${C.line}` }}>
        <h3 className="truncate font-medium" style={{ color: C.strong }}>
          {title}
          {count !== undefined && <span className="ml-[0.6ch] font-normal" style={{ color: C.dim }}>{count}</span>}
        </h3>
        {action && (
          <Link href={action.href} className={cn('shrink-0 hover:underline', FOCUS)} style={{ color: C.dim }}>
            Tutti
          </Link>
        )}
      </div>
      <div className="p-3">{children}</div>
    </div>
  )
}

/** name ........ value, one per line. */
const Row = ({ name, value, dim }: { name: ReactNode; value: ReactNode; dim?: boolean }) => (
  <div className="flex min-h-[26px] items-center justify-between gap-4">
    <span className="min-w-0 truncate" style={{ color: dim ? C.dim : C.text }}>{name}</span>
    <span className="shrink-0 tabular-nums" style={{ color: dim ? C.dim : C.strong }}>{value}</span>
  </div>
)

const shortDate = (date: string) =>
  new Date(date).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })

function Politics({ page, section }: { page: EntityPage; section: Section }) {
  const { council, members, elections, nextElection } = page.politics!
  const seats = council.reduce((n, p) => n + p.seats, 0)
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel title="Consiglio comunale" count={`${seats} seggi`} action={section.action}>
        <div className="mb-3 flex flex-wrap gap-[3px]" aria-hidden>
          {council.flatMap((p, i) =>
            Array.from({ length: p.seats }, (_, seat) => <span key={`${p.party}-${seat}`} className="h-3.5 w-3.5 rounded-[2px]" style={{ background: PARTY[i % PARTY.length] }} />)
          )}
        </div>
        {council.map((p, i) => (
          <Row key={p.party} name={<><span style={{ color: PARTY[i % PARTY.length] }}>▪</span> {p.party}</>} value={p.seats} />
        ))}
        <Row dim name="Maggioranza" value={Math.floor(seats / 2) + 1} />
      </Panel>
      <Panel title="Elezioni" count={`prossime ${shortDate(nextElection)}`}>
        <div className="grid gap-x-6 gap-y-4 sm:grid-cols-3">
          {elections.map((e) => (
            <div key={e.date} className="min-w-0">
              <div style={{ color: C.dim }}>{e.date.slice(0, 4)}, affluenza {Math.round(e.turnout!)}%</div>
              {e.results.slice(0, 4).map((r) => (
                <Row key={r.candidate} name={r.candidate} value={r.percentage.toLocaleString('it-IT', { minimumFractionDigits: 1 })} />
              ))}
            </div>
          ))}
        </div>
      </Panel>
      <Panel title="Giunta comunale" count={members.length} wide>
        <div className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {members.map((m) => (
            <div key={m.name} className="flex min-h-[26px] min-w-0 items-center gap-[1ch] whitespace-nowrap">
              <span className="shrink-0" style={{ color: C.strong }}>{m.name}</span>
              <span className="truncate" title={m.roleTitle} style={{ color: C.dim }}>{m.roleTitle}</span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  )
}

function Financials({ page }: { page: EntityPage }) {
  const f = page.financials!
  const years = f.years.map((y) => ({ year: y.year, forecast: y.type === 'forecast', in: totalOf(f, y.year, 'revenue'), out: totalOf(f, y.year, 'expense') }))
  const max = Math.max(...years.flatMap((y) => [y.in, y.out]))
  const billions = (n: number) => (n / 1000).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const bar = (n: number, color: string, faded: boolean) => (
    <span className="block h-[5px] rounded-[1px]" style={{ width: `${(n / max) * 100}%`, background: color, opacity: faded ? 0.45 : 1 }} />
  )
  return (
    <Panel title="Finanze" count="miliardi di euro">
      <div className="mb-1 flex gap-[2ch]">
        <span style={{ color: PARTY[3] }}>▪ entrate</span>
        <span style={{ color: PARTY[4] }}>▪ spese</span>
      </div>
      {years.map((y) => (
        <div key={y.year} className="grid h-[26px] grid-cols-[5ch_1fr_9ch] items-center gap-3 tabular-nums">
          <span style={{ color: C.dim }}>{y.year}{y.forecast && '*'}</span>
          <span className="space-y-[3px]">
            {bar(y.in, PARTY[3], y.forecast)}
            {bar(y.out, PARTY[4], y.forecast)}
          </span>
          <span className="text-right">{billions(y.in)} {billions(y.out)}</span>
        </div>
      ))}
      <div className="mt-1" style={{ color: C.dim }}>* previsione</div>
    </Panel>
  )
}

function Events({ page, section }: { page: EntityPage; section: Section }) {
  return (
    <Panel title="Eventi" count={page.events.length} action={section.action}>
      {page.events.slice(0, 11).map((e) => (
        <div key={e.id} className="flex min-h-[26px] items-center gap-[2ch]">
          <span className="shrink-0 tabular-nums" style={{ color: C.dim }}>{shortDate(e.date)}</span>
          <span className="truncate" title={e.title}>{e.title}</span>
        </div>
      ))}
    </Panel>
  )
}

const Text = ({ section }: { section: Section }) => (
  <Panel title={section.title}>
    <MarkdownContent content={section.insight!} className="max-w-[75ch] leading-relaxed [&_strong]:font-semibold [&_strong]:text-[#f1f1f1]" />
  </Panel>
)

/** These take the full row; the others go two to a row. */
const WIDE: SectionId[] = ['politics', 'administration']

export function Console() {
  const page = usePage()
  const shown = page.sections.filter((s) => s.state !== 'empty')
  const { ref, active, go } = useSectionNav(shown.map((s) => s.id))

  const body: Record<SectionId, (s: Section) => ReactNode> = {
    politics: (s) => <Politics page={page} section={s} />,
    administration: () => <ProvisionsSection {...page.provisions} />,
    financials: () => <Financials page={page} />,
    events: (s) => <Events page={page} section={s} />,
    performance: (s) => <Text section={s} />,
    community: (s) => <Text section={s} />,
  }

  return (
    <div ref={ref} className="min-h-[calc(100vh-56px)] text-[12.5px]" style={{ background: C.ground, color: C.text, fontFamily: MONO, fontFeatureSettings: '"zero" 1' }}>
      <header className="container pb-4 pt-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <h1 className="flex items-center gap-3 text-xl font-semibold" style={{ color: C.strong }}>
            <Avatar page={page} className="h-8 w-8" />
            {page.name}
          </h1>
          <dl className="flex flex-wrap gap-x-5 gap-y-1">
            {statsOf(page).map((s) => (
              <div key={s.label} className="flex gap-[0.8ch]">
                <dt style={{ color: C.dim }}>{s.label}</dt>
                <dd style={{ color: C.strong }}>{s.value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex gap-5 lg:ml-auto">
            {['Cerca', 'Chat', 'Confronta', 'Giochi'].map((label) => (
              <button key={label} type="button" className={cn('hover:underline', FOCUS)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-2" style={{ color: C.dim }}>
          Enti correlati <span style={{ color: C.text }}>{page.related.join(', ')}</span>
        </p>
      </header>

      {shown.length > 0 && (
        <nav aria-label="Sezioni" className="sticky top-14 z-30" style={{ background: C.ground, borderBottom: `1px solid ${C.line}` }}>
          <div className="no-scrollbar container flex gap-6 overflow-x-auto">
            {shown.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => go(s.id)}
                className={cn('h-10 shrink-0 border-b-2', FOCUS)}
                style={{ color: s.id === active ? C.strong : C.dim, borderColor: s.id === active ? C.strong : 'transparent' }}
              >
                {s.title}
              </button>
            ))}
          </div>
        </nav>
      )}

      <div className="container grid gap-3 pb-16 pt-3 lg:grid-cols-2">
        {shown.map((s) => (
          <section
            key={s.id}
            data-section={s.id}
            aria-label={s.title}
            className={cn('min-w-0 scroll-mt-[108px]', WIDE.includes(s.id) && 'lg:col-span-2')}
          >
            {body[s.id](s)}
          </section>
        ))}
        <Missing page={page} className="px-1 text-[12.5px] lg:col-span-2" />
      </div>
    </div>
  )
}
