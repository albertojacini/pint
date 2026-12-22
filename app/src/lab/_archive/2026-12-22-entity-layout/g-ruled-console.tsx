export const idea = 'A console page held together by two full-width rules only: two pixels above a section, one above a subsection. Everything else is set apart by space.'

import type { CSSProperties, ReactNode } from 'react'
import { MarkdownContent } from '@/components/custom-ui/markdown-content'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/cn'
import { palette, NEUTRAL } from '@/lib/icons/vocabulary.mjs'
import { relevantEvents, totalOf, type EntityEvent, type EntityPage, type Section, type SectionId } from './data'
import { usePage, useTheme, type Theme } from './frame'
import { Avatar, FOCUS, Missing, statsOf, useSectionNav } from './shared'

const MONO = '"Geist Mono", "JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace'
/** The two themes, as CSS variables on the page's root. `tint` darkens or lightens a Category's color until it reads as text. */
const THEMES: Record<Theme, Record<string, string>> = {
  light: {
    ground: '#ffffff', rule: '#a3a3a3', strong: '#0a0a0a', text: '#333333', dim: '#6b6b6b', empty: '#ebebeb',
    'party-0': '#c2417c', 'party-1': '#3767bd', 'party-2': '#1a8596', revenue: '#25794a', expense: '#a85a14',
    tint: '82%', 'tint-to': 'black',
  },
  dark: {
    ground: '#0f0f0f', rule: '#5c5c5c', strong: '#f1f1f1', text: '#c6c6c6', dim: '#8a8a8a', empty: '#242424',
    'party-0': '#e58bb4', 'party-1': '#8fb0ea', 'party-2': '#79c9d6', revenue: '#8fd0a8', expense: '#e8b27d',
    tint: '50%', 'tint-to': 'white',
  },
}
const variables = (theme: Theme) => Object.fromEntries(Object.entries(THEMES[theme]).map(([k, v]) => [`--${k}`, v])) as CSSProperties
const C = { ground: 'var(--ground)', rule: 'var(--rule)', strong: 'var(--strong)', text: 'var(--text)', dim: 'var(--dim)', empty: 'var(--empty)' }
const PARTY = ['var(--party-0)', 'var(--party-1)', 'var(--party-2)']
const REVENUE = 'var(--revenue)'
const EXPENSE = 'var(--expense)'

/** A root Category's color. */
const tint = (root: string | null) =>
  `color-mix(in oklab, ${(root && palette[root as keyof typeof palette]) || NEUTRAL} var(--tint), var(--tint-to))`
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
const shortDate = (date: string) =>
  new Date(date).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })
const decimal = (n: number) => n.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

// --- The layout: the only two lines on the page ---

/** double: two adjacent lines, so it reads as one slightly thicker. */
const Rule = ({ double }: { double?: boolean }) => (
  <div aria-hidden style={{ height: double ? 2 : 1, background: C.rule }} />
)

const Note = ({ children }: { children: ReactNode }) => (
  <span className="ml-[1ch] font-normal" style={{ color: C.dim }}>{children}</span>
)

function SectionBlock({ section, children }: { section: Section; children?: ReactNode }) {
  return (
    <section data-section={section.id} aria-label={section.title} className="scroll-mt-14">
      <Rule double />
      <div className="container pb-10 pt-2">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-[17px] font-semibold leading-6" style={{ color: C.strong }}>{section.title}</h2>
          {section.action && (
            <Link href={section.action.href} className={cn('shrink-0 hover:underline', FOCUS)} style={{ color: C.dim }}>
              <span className="sm:hidden">Tutto</span>
              <span className="hidden sm:inline">{section.action.label}</span>
            </Link>
          )}
        </div>
        {section.insight && (
          <MarkdownContent content={section.insight} className="mt-5 max-w-[75ch] leading-relaxed [&_strong]:font-semibold [&_strong]:text-[color:var(--strong)]" />
        )}
      </div>
      {children}
    </section>
  )
}

function Subsection({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <Rule />
      <div className="container pb-10 pt-2">
        <h3 className="font-medium leading-6" style={{ color: C.strong }}>
          {title}
          {note !== undefined && <Note>{note}</Note>}
        </h3>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  )
}

/** name and value, one per line. */
const Row = ({ name, value }: { name: ReactNode; value: ReactNode }) => (
  <div className="flex min-h-[26px] items-center justify-between gap-4">
    <span className="min-w-0 truncate">{name}</span>
    <span className="shrink-0 tabular-nums" style={{ color: C.strong }}>{value}</span>
  </div>
)

// --- Contents ---

function Politics({ politics }: { politics: NonNullable<EntityPage['politics']> }) {
  const { council, members, elections, nextElection } = politics
  const seats = council.reduce((n, p) => n + p.seats, 0)
  return (
    <>
      <Subsection title="Consiglio comunale" note={`${seats} seggi, maggioranza ${Math.floor(seats / 2) + 1}`}>
        <div className="space-y-2">
          {council.map((p, i) => (
            <div key={p.party} className="grid grid-cols-[5ch_3ch_1fr] items-start gap-x-3">
              <span>{p.party}</span>
              <span className="text-right tabular-nums" style={{ color: C.strong }}>{p.seats}</span>
              <span className="flex flex-wrap gap-[3px] pt-[3px]" aria-hidden>
                {Array.from({ length: p.seats }, (_, seat) => (
                  <span key={seat} className="h-3 w-3" style={{ background: PARTY[i % PARTY.length] }} />
                ))}
              </span>
            </div>
          ))}
        </div>
      </Subsection>
      <Subsection title="Giunta comunale" note={members.length}>
        <div className="grid gap-x-10 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {members.map((m) => (
            <div key={m.name} className="min-w-0">
              <span style={{ color: C.strong }}>{m.name}</span> <span style={{ color: C.dim }}>{m.roleTitle}</span>
            </div>
          ))}
        </div>
      </Subsection>
      <Subsection title="Elezioni" note={`prossime ${shortDate(nextElection)}`}>
        <div className="grid gap-x-10 gap-y-6 sm:grid-cols-3">
          {elections.map((e) => (
            <div key={e.date} className="min-w-0">
              <div style={{ color: C.dim }}>{e.date.slice(0, 4)}, affluenza {decimal(e.turnout!)}%</div>
              {e.results.map((r) => (
                <Row key={r.candidate} name={r.candidate} value={`${decimal(r.percentage)}%`} />
              ))}
            </div>
          ))}
        </div>
      </Subsection>
    </>
  )
}

function Provisions({ provisions }: { provisions: EntityPage['provisions'] }) {
  const filled = provisions.roots.filter((r) => r.total > 0)
  const none = provisions.roots.filter((r) => r.total === 0)
  return (
    <>
      <Subsection title={provisions.title} note={provisions.total}>
        <div className="space-y-5">
          {filled.map((root) => (
            <div key={root.key} className="grid gap-x-10 gap-y-1 lg:grid-cols-[34ch_1fr]">
              <div>
                <Link href={root.href} className={cn('font-semibold hover:underline', FOCUS)} style={{ color: tint(root.key) }}>
                  {sentence(root.title)}
                </Link>
                <Note>{root.total}</Note>
              </div>
              <div className="flex flex-wrap gap-x-[3ch] gap-y-1">
                {root.areas.map((a) => (
                  <span key={a.key}>
                    <Link href={a.href} className={cn('hover:underline', FOCUS)}>{a.title}</Link>
                    <Note>{a.count}</Note>
                  </span>
                ))}
              </div>
            </div>
          ))}
          <div className="grid gap-x-10 gap-y-1 lg:grid-cols-[34ch_1fr]" style={{ color: C.dim }}>
            <span>Ancora nulla in</span>
            <span className="flex flex-wrap gap-x-[3ch] gap-y-1">
              {none.map((r) => <span key={r.key}>{sentence(r.title)}</span>)}
            </span>
          </div>
        </div>
      </Subsection>
      {provisions.lists.map((list) => (
        <Subsection key={list.key} title={list.title}>
          <div className="grid gap-x-10 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {list.items.map((item) => (
              <div key={item.key} className="flex min-w-0 gap-[1ch]">
                <span aria-hidden style={{ color: tint(item.root) }}>▪</span>
                <span className="min-w-0">
                  <Link href={item.href} className={cn('hover:underline', FOCUS)}>{item.title}</Link>
                  {item.value && <Note>{item.value}</Note>}
                </span>
              </div>
            ))}
          </div>
        </Subsection>
      ))}
    </>
  )
}

function Financials({ data }: { data: NonNullable<EntityPage['financials']> }) {
  const years = data.years.map((y) => ({ ...y, in: totalOf(data, y.year, 'revenue'), out: totalOf(data, y.year, 'expense') }))
  const max = Math.max(...years.flatMap((y) => [y.in, y.out]))
  const actual = data.years.filter((y) => y.type === 'actual').at(-1)!
  const bar = (n: number, color: string, forecast: boolean) => (
    <span className="block h-[5px]" style={{ width: `${(n / max) * 100}%`, background: color, opacity: forecast ? 0.45 : 1 }} />
  )
  return (
    <>
      <Subsection title="Entrate e spese" note="miliardi di euro">
        <div className="grid grid-cols-[5ch_1fr_5ch_5ch] gap-x-3 tabular-nums sm:grid-cols-[5ch_1fr_8ch_8ch]">
          <span className="col-start-3 text-right" style={{ color: REVENUE }}><span className="sm:hidden">entr.</span><span className="hidden sm:inline">entrate</span></span>
          <span className="text-right" style={{ color: EXPENSE }}>spese</span>
        </div>
        {years.map((y) => (
          <div key={y.year} className="grid h-[26px] grid-cols-[5ch_1fr_5ch_5ch] items-center gap-x-3 tabular-nums sm:grid-cols-[5ch_1fr_8ch_8ch]">
            <span style={{ color: C.dim }}>{y.year}{y.type === 'forecast' && '*'}</span>
            <span className="space-y-[3px]">
              {bar(y.in, REVENUE, y.type === 'forecast')}
              {bar(y.out, EXPENSE, y.type === 'forecast')}
            </span>
            <span className="text-right">{decimal(y.in / 1000)}</span>
            <span className="text-right">{decimal(y.out / 1000)}</span>
          </div>
        ))}
        <div className="mt-2" style={{ color: C.dim }}>* previsione</div>
      </Subsection>
      <Subsection title={`Voci del ${actual.year}`} note="milioni di euro">
        <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
          {(['revenue', 'expense'] as const).map((type) => (
            <div key={type} className="min-w-0">
              <div style={{ color: type === 'revenue' ? REVENUE : EXPENSE }}>{type === 'revenue' ? 'entrate' : 'spese'}</div>
              {actual.items.filter((i) => i.type === type).map((i) => (
                <Row key={i.label} name={i.label} value={Math.round(i.amount).toLocaleString('it-IT')} />
              ))}
            </div>
          ))}
        </div>
      </Subsection>
    </>
  )
}

const DAY = 86_400_000

/** Every day of 53 weeks, from a Monday up to today. */
function lastYear() {
  const today = Math.floor(Date.now() / DAY) * DAY
  // getUTCDay counts from Sunday.
  const start = today - (((new Date(today).getUTCDay() + 6) % 7) + 52 * 7) * DAY
  return Array.from({ length: (today - start) / DAY + 1 }, (_, i) => new Date(start + i * DAY).toISOString().slice(0, 10))
}

/** A square per day, a column per week. */
function Calendar({ days, events }: { days: string[]; events: EntityEvent[] }) {
  const titles = new Map<string, string[]>()
  for (const e of events) titles.set(e.date, [...(titles.get(e.date) ?? []), e.title])
  const columns = { gridTemplateColumns: 'repeat(53, minmax(0, 1fr))' }
  const months = days.flatMap((d, i) => (d.endsWith('-01') ? [{ d, week: Math.floor(i / 7) + 1 }] : []))
  return (
    <div className="max-w-[760px]">
      <div className="grid gap-px sm:gap-[3px]" style={columns} aria-hidden>
        {months.map(({ d, week }, i) => (
          // Every other month on a phone, where they would run into each other.
          <span key={d} className={cn('w-0 whitespace-nowrap', i % 2 === 1 && 'invisible sm:visible')} style={{ gridColumn: week, gridRow: 1, color: C.dim }}>
            {new Date(d).toLocaleDateString('it-IT', { month: 'short', timeZone: 'UTC' })}
          </span>
        ))}
      </div>
      <div className="mt-1 grid grid-flow-col grid-rows-7 gap-px sm:gap-[3px]" style={columns}>
        {days.map((d) => {
          const here = titles.get(d)
          return <span key={d} title={here && `${shortDate(d)} ${here.join(', ')}`} className="aspect-square" style={{ background: here ? REVENUE : C.empty }} />
        })}
      </div>
    </div>
  )
}

function Events({ events }: { events: EntityEvent[] }) {
  const days = lastYear()
  const list = (items: EntityEvent[]) => (
    <div className="grid gap-x-10 gap-y-1.5 lg:grid-cols-2">
      {items.map((e) => (
        <div key={e.id} className="flex min-w-0 gap-[2ch]">
          <span className="shrink-0 tabular-nums" style={{ color: C.dim }}>{shortDate(e.date)}</span>
          <span className="min-w-0">{e.title}</span>
        </div>
      ))}
    </div>
  )
  return (
    <>
      <Subsection title="Ultimi dodici mesi" note={`${events.filter((e) => days.includes(e.date)).length} eventi`}>
        <Calendar days={days} events={events} />
      </Subsection>
      <Subsection title="Più rilevanti">{list(relevantEvents(events))}</Subsection>
      <Subsection title="Più recenti">{list(events.slice(0, 10))}</Subsection>
    </>
  )
}

const TYPE = { city: 'Città', district: 'Municipio' }

export function RuledConsole() {
  const page = usePage()
  const { theme } = useTheme()
  const shown = page.sections.filter((s) => s.state !== 'empty')
  const { ref, go } = useSectionNav(shown.map((s) => s.id))

  const body: Partial<Record<SectionId, ReactNode>> = {
    politics: page.politics && <Politics politics={page.politics} />,
    administration: page.provisions.total > 0 && <Provisions provisions={page.provisions} />,
    financials: page.financials && <Financials data={page.financials} />,
    events: page.events.length > 0 && <Events events={page.events} />,
  }

  return (
    <div ref={ref} className="min-h-[calc(100vh-56px)] text-[13px] leading-5" style={{ ...variables(theme), background: C.ground, color: C.text, fontFamily: MONO, fontFeatureSettings: '"zero" 1' }}>
      <header className="container space-y-5 pb-10 pt-6">
        <nav aria-label="Percorso" className="flex gap-[1ch]" style={{ color: C.dim }}>
          <Link href="/entities" className={cn('hover:underline', FOCUS)}>Enti</Link>
          <span aria-hidden>›</span>
          <span>{page.name}</span>
        </nav>
        <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-4">
          <h1 className="flex items-center gap-3 text-2xl font-semibold" style={{ color: C.strong }}>
            <Avatar page={page} className="h-9 w-9" />
            {page.name}
          </h1>
          <div className="flex gap-[3ch]">
            {['Cerca', 'Chat', 'Confronta', 'Giochi'].map((label) => (
              <button key={label} type="button" className={cn('hover:underline', FOCUS)}>{label}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-x-[3ch] gap-y-1" style={{ color: C.dim }}>
          <span style={{ color: C.text }}>{TYPE[page.type]}</span>
          {page.tags.slice(0, 3).map((t) => <span key={t.id}>#{t.name}</span>)}
          {page.tags.length > 3 && <span>+{page.tags.length - 3}</span>}
        </div>
        <dl className="flex flex-wrap gap-x-[3ch] gap-y-1">
          {statsOf(page).map((s) => (
            <div key={s.label} className="flex gap-[1ch]">
              <dt style={{ color: C.dim }}>{s.label}</dt>
              <dd style={{ color: C.strong }}>{s.value}</dd>
            </div>
          ))}
        </dl>
        <p>
          <span style={{ color: C.dim }}>Enti correlati</span> {page.related.join(', ')}
        </p>
        {shown.length > 0 && (
          <nav aria-label="Sezioni" className="flex flex-wrap gap-x-[3ch] gap-y-1">
            {shown.map((s) => (
              <button key={s.id} type="button" onClick={() => go(s.id)} className={cn('underline decoration-1 underline-offset-4 hover:no-underline', FOCUS)} style={{ color: C.strong }}>
                {s.title}
              </button>
            ))}
          </nav>
        )}
      </header>

      {shown.map((s) => (
        <SectionBlock key={s.id} section={s}>{body[s.id]}</SectionBlock>
      ))}
      {shown.length < page.sections.length && (
        <>
          <Rule double />
          <div className="container pb-10 pt-2"><Missing page={page} className="text-[13px] text-[color:var(--dim)]" /></div>
        </>
      )}
    </div>
  )
}
