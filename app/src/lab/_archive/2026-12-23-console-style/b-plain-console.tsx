export const idea = 'The site as plain console output, in Geist Mono: two text sizes, two full-width rules, and one color for what you can follow. What you point at or have picked turns inverse, like a cursor.'

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { MarkdownContent } from '@/components/custom-ui/markdown-content'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/cn'
import { datasets, provisionLists, provisionPages, relevantEvents, totalOf, type EntityEvent, type EntityPage, type ProvisionRow } from './data'
import { setView, useView, type Theme } from './frame'
import { MONO, useGeistMono } from './shared'

// --- The rules of the style ---

const COLORS: Record<Theme, Record<string, string>> = {
  Light: { ground: '#ffffff', strong: '#000000', text: '#2e2e2e', dim: '#6a6a6a', rule: '#a3a3a3', link: '#1a3fd4' },
  Dark: { ground: '#000000', strong: '#ffffff', text: '#cfcfcf', dim: '#8f8f8f', rule: '#5c5c5c', link: '#93a9ff' },
}

const STRONG = 'text-[color:var(--strong)]'
const DIM = 'text-[color:var(--dim)]'
/** Pointed at, focused or picked: inverse. */
const INVERSE = 'bg-[color:var(--strong)] text-[color:var(--ground)]'
const POINTED =
  'outline-none hover:bg-[color:var(--strong)] hover:text-[color:var(--ground)] focus-visible:bg-[color:var(--strong)] focus-visible:text-[color:var(--ground)]'

const A = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className={cn('text-[color:var(--link)]', POINTED)}>{children}</Link>
)

const Toggle = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={cn('text-left', on ? INVERSE : cn('text-[color:var(--link)]', POINTED))}>
    {children}
  </button>
)

const Rule = ({ thick }: { thick?: boolean }) => <div aria-hidden className={cn('bg-[color:var(--rule)]', thick ? 'h-0.5' : 'h-px')} />

const Dim = ({ children }: { children: ReactNode }) => <span className={DIM}>{children}</span>

function Section({ id, title, note, action, children }: { id?: string; title: string; note?: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <section id={id} data-section={id} className="scroll-mt-10">
      <Rule thick />
      <div className="container pb-11 pt-[11px]">
        <div className="flex items-baseline justify-between gap-[2ch]">
          <h2 className={cn('font-bold', STRONG)}>
            {title}
            {note !== undefined && <span className={cn('ml-[1ch] font-normal', DIM)}>{note}</span>}
          </h2>
          {action}
        </div>
        {children && <div className="mt-[11px]">{children}</div>}
      </div>
    </section>
  )
}

/** Follows a Section, or another Part. */
function Part({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <Rule />
      <div className="container pb-11 pt-[11px]">
        <h3 className={STRONG}>
          {title}
          {note !== undefined && <span className={cn('ml-[1ch]', DIM)}>{note}</span>}
        </h3>
        <div className="mt-[11px]">{children}</div>
      </div>
    </div>
  )
}

/** name  value, one per line. */
const Facts = ({ facts }: { facts: Array<[string, ReactNode] | null | undefined | false> }) => (
  <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-[3ch]">
    {facts.map(
      (fact) =>
        fact && (
          <div key={fact[0]} className="contents">
            <dt className={DIM}>{fact[0]}</dt>
            <dd className={STRONG}>{fact[1]}</dd>
          </div>
        )
    )}
  </dl>
)

const Prose = ({ children }: { children: string }) => (
  <MarkdownContent
    content={children}
    className="max-w-[72ch] [&_em]:not-italic [&_p+p]:mt-[22px] [&_strong]:font-bold [&_strong]:text-[color:var(--strong)]"
  />
)

/** The written summary of a section, and that it was generated. */
const Insight = ({ children }: { children?: string }) =>
  children ? (
    <div className="max-w-[72ch]">
      <Prose>{children}</Prose>
      <Dim>Sintesi generata</Dim>
    </div>
  ) : null

const Bar = ({ share, dim }: { share: number; dim?: boolean }) => (
  <span aria-hidden className="block h-[9px]" style={{ width: `${share * 100}%`, background: dim ? 'var(--dim)' : 'var(--strong)' }} />
)

/** Items one after the other, wrapping like words. */
const Run = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap gap-x-[3ch]">{children}</div>

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
const shortDate = (date: string) =>
  new Date(date).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
const number = (n: number, digits = 0) => n.toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: true })
const listOf = (items: string[]) => new Intl.ListFormat('it').format(items)

// --- Around every page ---

function Bars() {
  const { theme } = useView()
  return (
    <div className="container flex flex-wrap justify-between gap-x-[3ch] py-[11px]">
      <nav aria-label="Sito" className="flex gap-x-[2ch] sm:gap-x-[3ch]">
        <Link href="/" className={cn('font-bold', STRONG, POINTED)}>pint</Link>
        <A href="/entities">enti</A>
        <A href="/ideas">idee</A>
        <A href="/projects">progetti</A>
      </nav>
      <div className="flex gap-x-[2ch] sm:gap-x-[3ch]">
        <A href="/search">cerca</A>
        <A href="/en">en</A>
        <Toggle on={false} onClick={() => setView({ theme: theme === 'Dark' ? 'Light' : 'Dark' })}>
          {theme === 'Dark' ? 'chiaro' : 'scuro'}
        </Toggle>
      </div>
    </div>
  )
}

/** Where the page is, its name, one line about it, and what is known at a glance. */
function Top({ path, title, line, children }: { path: Array<[string, string]>; title: string; line?: ReactNode; children?: ReactNode }) {
  return (
    <header className="container pb-[33px] pt-[22px]">
      <nav aria-label="Percorso">
        {path.map(([label, href]) => (
          <span key={href}>
            <A href={href}>{label}</A> <Dim>/</Dim>{' '}
          </span>
        ))}
      </nav>
      <h1 className={cn('mt-[11px] max-w-[40ch] text-[22px] font-bold leading-[33px]', STRONG)}>{title}</h1>
      {line && <p className="max-w-[72ch]">{line}</p>}
      {children && <div className="mt-[22px]">{children}</div>}
    </header>
  )
}

/** The page's sections in a line that stays in view; the one being read is inverse. */
function Sections({ sections }: { sections: Array<{ id: string; title: string }> }) {
  const ref = useRef<HTMLElement>(null)
  const [active, setActive] = useState<string>()
  useEffect(() => {
    const page = ref.current!.parentElement!
    const view = page.ownerDocument.defaultView!
    const update = () => {
      const passed = Array.from(page.querySelectorAll<HTMLElement>('[data-section]')).filter((el) => el.getBoundingClientRect().top < 80)
      setActive(passed.at(-1)?.dataset.section)
    }
    update()
    view.addEventListener('scroll', update, { passive: true })
    return () => view.removeEventListener('scroll', update)
  }, [])
  return (
    <nav ref={ref} aria-label="Sezioni" className="sticky top-0 z-10 bg-[color:var(--ground)] py-[9px]">
      <div className="container no-scrollbar flex gap-x-[2ch] overflow-x-auto whitespace-nowrap">
        {sections.map((s) => (
          <a key={s.id} href={`#${s.id}`} className={active === s.id ? INVERSE : cn('text-[color:var(--link)]', POINTED)}>
            {s.title}
          </a>
        ))}
      </div>
    </nav>
  )
}

// --- Overview ---

const TYPE = { city: 'città', district: 'municipio' }

function Politics({ politics }: { politics: NonNullable<EntityPage['politics']> }) {
  const { council, members, elections, nextElection } = politics
  const seats = council.reduce((n, p) => n + p.seats, 0)
  return (
    <>
      <Part title="Consiglio comunale" note={`${seats} seggi, maggioranza ${Math.floor(seats / 2) + 1}`}>
        {council.map((p) => (
          <div key={p.party} className="grid grid-cols-[5ch_3ch_minmax(0,40ch)] items-center gap-x-[2ch]">
            <span>{p.party}</span>
            <span className={cn('text-right', STRONG)}>{p.seats}</span>
            <Bar share={p.seats / seats} />
          </div>
        ))}
      </Part>
      <Part title="Giunta comunale" note={members.length}>
        {members.map((m) => (
          <div key={m.name} className="sm:grid sm:grid-cols-[24ch_minmax(0,1fr)] sm:gap-x-[2ch]">
            <span className={STRONG}>{m.name}</span>{' '}
            <Dim>{m.roleTitle}</Dim>
          </div>
        ))}
      </Part>
      <Part title="Elezioni" note={`prossime ${shortDate(nextElection)}`}>
        <div className="grid gap-x-[6ch] gap-y-[22px] md:grid-cols-3">
          {elections.map((e) => (
            <div key={e.date}>
              <Dim>{e.date.slice(0, 4)}, affluenza {number(e.turnout!, 1)}%</Dim>
              {e.results.map((r) => (
                <div key={r.candidate} className="grid grid-cols-[14ch_6ch] gap-x-[2ch]">
                  <span>{r.candidate}</span>
                  <span className={cn('text-right', STRONG)}>{number(r.percentage, 1)}%</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </Part>
    </>
  )
}

function Administration({ provisions }: { provisions: EntityPage['provisions'] }) {
  const none = provisions.roots.filter((r) => r.total === 0)
  return (
    <>
      <Part title={provisions.title} note={provisions.total}>
        <div className="space-y-[11px] lg:space-y-0">
          {provisions.roots.filter((r) => r.total > 0).map((root) => (
            <div key={root.key} className="lg:grid lg:grid-cols-[40ch_minmax(0,1fr)] lg:gap-x-[2ch]">
              <span>
                <A href={root.href}>{sentence(root.title)}</A> <Dim>{root.total}</Dim>
              </span>
              <Run>
                {root.areas.map((a) => (
                  <span key={a.key}>
                    <A href={a.href}>{a.title.toLowerCase()}</A> <Dim>{a.count}</Dim>
                  </span>
                ))}
              </Run>
            </div>
          ))}
        </div>
        {none.length > 0 && (
          <p className={cn('mt-[22px] max-w-[72ch]', DIM)}>Ancora nulla in {listOf(none.map((r) => r.title.toLowerCase()))}.</p>
        )}
      </Part>
      {provisions.lists.map((list) => (
        <Part key={list.key} title={list.title}>
          {list.items.map((item) => (
            <div key={item.key}>
              <A href={item.href}>{item.title}</A> {item.value && <Dim>{item.value}</Dim>}
            </div>
          ))}
        </Part>
      ))}
    </>
  )
}

function Financials({ data }: { data: NonNullable<EntityPage['financials']> }) {
  const years = data.years.map((y) => ({ ...y, in: totalOf(data, y.year, 'revenue'), out: totalOf(data, y.year, 'expense') }))
  const max = Math.max(...years.flatMap((y) => [y.in, y.out]))
  const last = data.years.filter((y) => y.type === 'actual').at(-1)!
  return (
    <>
      <Part title="Entrate e spese" note="miliardi di euro">
        <div className="max-w-[80ch]">
          <div className={cn('grid grid-cols-[5ch_8ch_7ch] gap-x-[2ch] text-right', DIM)}>
            <span />
            <span>entrate</span>
            <span>spese</span>
          </div>
          {years.map((y) => (
            <div key={y.year} className="grid grid-cols-[5ch_8ch_7ch_minmax(0,1fr)] items-center gap-x-[2ch]">
              <Dim>{y.year}{y.type === 'forecast' && '*'}</Dim>
              <span className={cn('text-right', STRONG)}>{number(y.in / 1000, 1)}</span>
              <span className="text-right">{number(y.out / 1000, 1)}</span>
              <span className="space-y-px [&>span]:h-[6px]">
                <Bar share={y.in / max} />
                <Bar share={y.out / max} dim />
              </span>
            </div>
          ))}
          <Dim>* previsione</Dim>
        </div>
      </Part>
      <Part title={`Voci del ${last.year}`} note="milioni di euro">
        <div className="grid gap-x-[6ch] gap-y-[22px] md:grid-cols-[max-content_max-content]">
          {(['revenue', 'expense'] as const).map((type) => (
            <div key={type}>
              <Dim>{type === 'revenue' ? 'entrate' : 'spese'}</Dim>
              {last.items.filter((i) => i.type === type).map((i) => (
                <div key={i.label} className="grid grid-cols-[24ch_6ch] gap-x-[2ch]">
                  <span>{i.label}</span>
                  <span className={cn('text-right', STRONG)}>{number(i.amount)}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </Part>
    </>
  )
}

function Events({ events }: { events: EntityEvent[] }) {
  const months = [...new Set(events.map((e) => e.date.slice(0, 7)))].reverse()
  const list = (items: EntityEvent[]) =>
    items.map((e) => (
      <div key={e.id} className="grid grid-cols-[10ch_minmax(0,1fr)] gap-x-[2ch]">
        <Dim>{shortDate(e.date)}</Dim>
        <span>{e.title}</span>
      </div>
    ))
  return (
    <>
      <Part title="Per mese" note={`${events.length} in tutto`}>
        <Run>
          {months.map((month) => (
            <span key={month}>
              <Dim>{new Date(month).toLocaleDateString('it-IT', { month: 'short', year: '2-digit', timeZone: 'UTC' })}</Dim>{' '}
              <span className={STRONG}>{events.filter((e) => e.date.startsWith(month)).length}</span>
            </span>
          ))}
        </Run>
      </Part>
      <Part title="Più rilevanti">{list(relevantEvents(events))}</Part>
      <Part title="Più recenti">{list(events.slice(0, 10))}</Part>
    </>
  )
}

function Overview() {
  const page = datasets[useView().data]
  const { politics, provisions, financials, events, stats } = page
  const shown = page.sections.filter((s) => s.state !== 'empty')
  const missing = page.sections.filter((s) => s.state === 'empty')
  const body: Record<string, ReactNode> = {
    politics: politics && <Politics politics={politics} />,
    administration: provisions.total > 0 && <Administration provisions={provisions} />,
    financials: financials && <Financials data={financials} />,
    events: events.length > 0 && <Events events={events} />,
  }
  return (
    <>
      <Top path={[['enti', '/entities']]} title={page.name}>
        <Facts
          facts={[
            ['tipo', TYPE[page.type]],
            ['abitanti', number(page.population)],
            stats && ['superficie', `${number(stats.area, 1)} km²`],
            stats && ['densità', `${number(stats.density)} ab./km²`],
            stats && ['PIL pro capite', `€ ${number(stats.gdpPerCapita)}`],
            stats && ['disoccupazione', `${number(stats.unemploymentRate, 1)}%`],
            stats && ['povertà', `${number(stats.povertyRate, 1)}%`],
            page.tags.length > 0 && ['temi', page.tags.map((t) => t.name).join(', ')],
            ['enti correlati', page.related.map((name, i) => <span key={name}>{i > 0 && ', '}<A href="/entities">{name}</A></span>)],
          ]}
        />
        <div className="mt-[22px]">
          <Run>
            {['chat', 'confronta', 'giochi'].map((label) => <A key={label} href={`/${label}`}>{label}</A>)}
          </Run>
        </div>
      </Top>
      {shown.length > 0 && <Sections sections={shown} />}
      {shown.map((s) => (
        <div key={s.id}>
          <Section id={s.id} title={s.title} action={s.action && <A href={s.action.href}>tutto</A>}>
            {s.insight && <Insight>{s.insight}</Insight>}
          </Section>
          {body[s.id]}
        </div>
      ))}
      {missing.length > 0 && (
        <Section title="Da completare">
          <p className="max-w-[72ch]">Non abbiamo ancora dati su {listOf(missing.map((s) => s.title.toLowerCase()))}.</p>
        </Section>
      )}
    </>
  )
}

// --- Provisions ---

const STATUS: Record<string, string> = { active: 'attiva' }
const statusOf = (p: ProvisionRow) => (p.status ? (STATUS[p.status] ?? p.status) : null)

function Provisions() {
  const { data } = useView()
  const entity = datasets[data]
  const all = provisionLists[data]
  const [text, setText] = useState('')
  const [root, setRoot] = useState<string | null>(null)
  const [byYear, setByYear] = useState(false)

  const matching = all.filter((p) => p.title.toLowerCase().includes(text.trim().toLowerCase()))
  const roots = entity.provisions.roots.filter((r) => r.total > 0)
  const rows = matching.filter((p) => !root || p.root?.key === root)
  // Newest first, those without a date last.
  if (byYear) rows.sort((a, b) => (b.startsOn ?? '').localeCompare(a.startsOn ?? ''))
  const columns = 'md:grid md:grid-cols-[minmax(0,60ch)_34ch_8ch_4ch] md:gap-x-[2ch]'

  return (
    <>
      <Top path={[['enti', '/entities'], [entity.name, `/entities/${entity.slug}`]]} title="Disposizioni" />
      {all.length === 0 ? (
        <Section title="Nessuna disposizione">
          <p className="max-w-[72ch]">Non ne abbiamo ancora raccolte per {entity.name}.</p>
        </Section>
      ) : (
        <>
          <Rule thick />
          <div className="container space-y-[11px] pb-[22px] pt-[11px]">
            <label className="flex max-w-[60ch] gap-x-[2ch]">
              <Dim>cerca</Dim>
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="nel titolo"
                className="min-w-0 flex-1 rounded-none border-0 border-b border-[color:var(--rule)] bg-transparent p-0 text-[color:var(--strong)] caret-[color:var(--link)] outline-none placeholder:text-[color:var(--dim)] focus:border-[color:var(--strong)]"
              />
            </label>
            <Run>
              <Toggle on={root === null} onClick={() => setRoot(null)}>tutte {matching.length}</Toggle>
              {roots.map((r) => (
                <Toggle key={r.key} on={root === r.key} onClick={() => setRoot(root === r.key ? null : r.key)}>
                  {r.title.toLowerCase()} {matching.filter((p) => p.root?.key === r.key).length}
                </Toggle>
              ))}
            </Run>
            <Run>
              <Dim>in ordine di</Dim>
              <Toggle on={!byYear} onClick={() => setByYear(false)}>titolo</Toggle>
              <Toggle on={byYear} onClick={() => setByYear(true)}>anno</Toggle>
            </Run>
          </div>
          <Rule />
          <div className="container pb-11 pt-[11px]">
            <div className={cn('hidden', columns, DIM)}>
              <span>titolo</span>
              <span>area</span>
              <span>stato</span>
              <span>dal</span>
            </div>
            {rows.map((p) => (
              <div key={p.slug} className={cn('pb-[11px] md:pb-0', columns)}>
                <div><A href={p.href}>{p.title}</A></div>
                <span className={cn('md:truncate', DIM)}>{p.area?.toLowerCase()}</span>{' '}
                <span>{statusOf(p)}</span>{' '}
                <span>{p.startsOn?.slice(0, 4)}</span>
              </div>
            ))}
            {rows.length === 0 && <p>Nessun titolo contiene “{text}”. Prova con una parola più corta.</p>}
          </div>
        </>
      )}
    </>
  )
}

// --- One provision ---

const EFFECT = { creates: 'crea', changes: 'modifica', ends: 'chiude' }

function Provision() {
  const ti = useTranslations('initiatives')
  const p = provisionPages[useView().data]
  const missing = [
    !p.description && 'descrizione',
    p.sources.length === 0 && 'fonti',
    'obiettivi e risultati',
    'impatto economico',
    'confronto con altre città',
  ].filter((x): x is string => !!x)
  return (
    <>
      <Top
        path={[['enti', '/entities'], ['Comune di Milano', '/entities/comune-di-milano'], ['disposizioni', '/entities/comune-di-milano/provisions']]}
        title={p.title}
        line={p.tagline}
      >
        <Facts
          facts={[
            statusOf(p) !== null && ['stato', statusOf(p)],
            !!p.startsOn && ['dal', shortDate(p.startsOn)],
            !!p.endsOn && ['al', shortDate(p.endsOn)],
            p.root && ['area', <A key="a" href={`/entities/comune-di-milano/provisions?category=${p.root.key}`}>{p.root.title.toLowerCase()}</A>],
            p.parent && ['parte di', <A key="p" href={p.parent.href}>{p.parent.title}</A>],
            ...p.highlights.map((h): [string, string] => [h.label.toLowerCase(), h.value]),
          ]}
        />
      </Top>

      {p.description && (
        <Section id="description" title="Descrizione">
          <Prose>{p.description}</Prose>
        </Section>
      )}

      {p.initiatives.length > 0 && (
        <Section id="initiatives" title="Iniziative" note={p.initiatives.length}>
          <div className="space-y-[11px]">
            {p.initiatives.map((i) => {
              const date = i.endedOn ?? i.targetOn
              return (
                <div key={i.slug} className="sm:grid sm:grid-cols-[10ch_minmax(0,1fr)] sm:gap-x-[2ch]">
                  <Dim>{EFFECT[i.effect]}</Dim>
                  <div>
                    <A href={`/entities/comune-di-milano/initiatives/${i.slug}`}>{i.title}</A>
                    <div>
                      {[i.status && ti(i.status).toLowerCase(), date && `${i.endedOn ? 'il' : 'prevista per il'} ${shortDate(date)}`].filter(Boolean).join(' ')}
                    </div>
                    {i.tagline && <div className={cn('max-w-[72ch]', DIM)}>{i.tagline}</div>}
                  </div>
                </div>
              )
            })}
          </div>
        </Section>
      )}

      {p.table && (
        <Section id="data" title={p.table.title}>
          <p className="max-w-[72ch]">{p.table.description}</p>
          <div className="my-[22px] overflow-x-auto">
            <table className="border-collapse text-left">
              <thead className={DIM}>
                <tr>{p.table.headers.map((h) => <th key={h} className="p-0 pr-[3ch] font-normal">{h.toLowerCase()}</th>)}</tr>
              </thead>
              <tbody>
                {p.table.rows.map((row) => (
                  <tr key={row[0]}>{row.map((cell) => <td key={cell} className={cn('p-0 pr-[3ch]', STRONG)}>{cell}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <Dim>{p.table.notes}</Dim>
        </Section>
      )}

      {p.sources.length > 0 && (
        <Section id="sources" title="Fonti" note={p.sources.length}>
          <div className="max-w-[72ch] space-y-[11px]">
            {p.sources.map((s) => (
              <div key={s.id}>
                <div>{s.url ? <A href={s.url}>{s.title}</A> : s.title}</div>
                <Dim>{[s.publisher, s.fetchedOn && `consultato il ${shortDate(s.fetchedOn)}`].filter(Boolean).join(', ')}</Dim>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section id="discussions" title="Discussioni" note={0}>
        <p><A href="/discussions/new">Avvia la prima discussione</A></p>
      </Section>

      <Section title="Da completare">
        <p className="max-w-[72ch]">Non abbiamo ancora dati su {listOf(missing)}.</p>
      </Section>
    </>
  )
}

export function PlainConsole() {
  const { page, theme } = useView()
  useGeistMono()
  const colors = Object.fromEntries(Object.entries(COLORS[theme]).map(([name, value]) => [`--${name}`, value]))
  return (
    <div
      className="min-h-screen bg-[color:var(--ground)] text-[12.5px] leading-[22px] text-[color:var(--text)]"
      style={{
        ...(colors as CSSProperties),
        colorScheme: theme.toLowerCase(),
        fontFamily: MONO,
      }}
    >
      <Bars />
      <Rule />
      <main>{page === 'Overview' ? <Overview /> : page === 'Provisions' ? <Provisions /> : <Provision />}</main>
      <Rule thick />
      <footer className="container py-[22px]">
        <Run>
          <A href="/about">chi siamo</A>
          <A href="/how-it-works">come funziona</A>
          <A href="/contact">contatti</A>
          <A href="https://github.com/pint-platform/pint">codice</A>
        </Run>
      </footer>
    </div>
  )
}
