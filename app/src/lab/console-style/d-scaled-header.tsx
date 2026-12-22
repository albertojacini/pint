export const idea = 'The inline header, carried into the first section, with a size for each role: large for the name, then the section, then what you read, small for context. Titles run into their content; plain boxes only where the shipped page has one, a grid only where figures are compared.'

import { Fragment, useState, type CSSProperties, type ReactNode } from 'react'
import {
  Building, Building2, Car, Crown, Gamepad2, GitCompareArrows, GraduationCap, Heart, Home, Leaf, Map as MapIcon, Megaphone, MessageCircle,
  Palette, Plane, Search, Shield, Sparkles, Trophy, Vote, Wallet, type LucideIcon,
} from 'lucide-react'
import { formatElectionDate, formatFullElectionDate, formatTimeUntil } from '@/components/administrations/election-utils'
import { MarkdownContent } from '@/components/custom-ui/markdown-content'
import { ProvisionIcon } from '@/components/provisions/provision-icon'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/cn'
import { datasets, provisionLists, provisionPages, type EntityPage, type Section as SectionData } from './data'
import { setView, useView, type Theme } from './frame'
import { MONO, useGeistMono } from './shared'

const COLORS: Record<Theme, Record<string, string>> = {
  Light: { ground: '#f8f8fb', bar: '#f0f0f5', line: '#dddee8', strong: '#23242f', text: '#4a4c5e', dim: '#686b80', link: '#4050bd', type: '#0f766a', near: '#8a5a00', 'party-0': '#c2508a', 'party-1': '#4a72c4', 'party-2': '#2b8f9e', mix: '88%', tint: '#e2e5f8' },
  Dark: { ground: '#1b1c24', bar: '#21222c', line: '#31333f', strong: '#ecedf4', text: '#bcbecd', dim: '#8f92a6', link: '#a5b1f7', type: '#6fcabb', near: '#e3b562', 'party-0': '#de86b0', 'party-1': '#86a7e6', 'party-2': '#72c1cd', mix: '62%', tint: '#30365a' },
}

/** The only box: where the shipped page has one. */
const BOX = 'rounded-md border border-[color:var(--line)] bg-[color:var(--bar)] px-3 py-1.5'

/** One size per role. */
const CONTEXT = 'text-[12px] leading-5'
const READ = 'text-[14px] leading-6'
const SECTION = 'text-[18px] leading-7'
const NAME = 'text-[22px] leading-[30px] sm:text-[28px] sm:leading-9'

const STRONG = 'text-[color:var(--strong)]'
const DIM = 'text-[color:var(--dim)]'
/** Room for the highlight, without moving the text. */
const TARGET =
  '-mx-[5px] rounded px-[5px] py-px outline-none transition-colors duration-100 hover:bg-[color:var(--tint)] focus-visible:bg-[color:var(--tint)] focus-visible:outline-1 focus-visible:outline-[color:var(--link)]'

const A = ({ href, quiet, children }: { href: string; quiet?: boolean; children: ReactNode }) => (
  <Link href={href} className={cn(TARGET, quiet ? 'hover:text-[color:var(--strong)]' : 'text-[color:var(--link)]')}>{children}</Link>
)

/** A value and what it is: "59 attive". */
const Fact = ({ value, children }: { value: ReactNode; children?: ReactNode }) => (
  <span>
    <span className={STRONG}>{value}</span>
    {children && <span className={DIM}> {children}</span>}
  </span>
)

/** What it is, then the value: "Density 8.2k/km²". */
const Named = ({ name, children }: { name: string; children: ReactNode }) => (
  <span>
    <span className={DIM}>{name}</span> {children}
  </span>
)

/** Items one after the other, wrapping like words. */
const Run = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap gap-x-[3ch]">{children}</div>

/** As the shipped stats write them: 1.5M, 8.2k. */
const compact = (n: number) =>
  n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}M` : n >= 1_000 ? `${+(n / 1_000).toFixed(1)}k` : `${n}`
const longDate = (date: string) => new Date(date).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

function SiteBar() {
  const { theme } = useView()
  return (
    <div className="bg-[color:var(--bar)]">
      <div className="container flex h-9 items-center justify-between">
        <nav aria-label="Sito" className="flex gap-x-[2ch]">
          <Link href="/" className={cn('font-semibold', STRONG, TARGET)}>pint</Link>
          <A quiet href="/entities">enti</A>
          <A quiet href="/ideas">idee</A>
          <A quiet href="/projects">progetti</A>
        </nav>
        <div className="flex gap-x-[2ch]">
          <A quiet href="/search">cerca</A>
          <A quiet href="/en">en</A>
          <button type="button" onClick={() => setView({ theme: theme === 'Dark' ? 'Light' : 'Dark' })} className={cn(TARGET, 'hover:text-[color:var(--strong)]')}>
            {theme === 'Dark' ? 'chiaro' : 'scuro'}
          </button>
        </div>
      </div>
    </div>
  )
}

type Tab = { key: string; title: string; figure?: ReactNode }

/** The parts of the page, each with its figure. Here they only show which is picked: the parts are not drawn. */
function Tabs({ tabs }: { tabs: Tab[] }) {
  const [active, setActive] = useState(tabs[0]?.key)
  return (
    <div className="border-b border-[color:var(--line)]">
      <nav aria-label="Sezioni" className="container no-scrollbar flex gap-x-[1ch] overflow-x-auto whitespace-nowrap pb-2.5 text-[14px] leading-6">
        {tabs.map((t, i) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={active === t.key}
            onClick={() => setActive(t.key)}
            className={cn(TARGET, 'mx-0 shrink-0', i === 0 && '-ml-[5px]', active === t.key && 'bg-[color:var(--tint)] text-[color:var(--link)]')}
          >
            {t.title}
            {t.figure !== undefined && <span className={active === t.key ? 'opacity-80' : DIM}> {t.figure}</span>}
          </button>
        ))}
      </nav>
    </div>
  )
}

/** A button with its icon; on a phone the icon alone. */
const Action = ({ icon: Icon, label }: { icon: LucideIcon; label: string }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className="flex h-[26px] items-center gap-[1ch] rounded-md border border-[color:var(--line)] bg-[color:var(--bar)] px-[7px] text-[color:var(--strong)] outline-none transition-colors duration-100 hover:border-[color:var(--link)] hover:bg-[color:var(--tint)] focus-visible:border-[color:var(--link)] focus-visible:bg-[color:var(--tint)] sm:px-[1.2ch]"
  >
    <Icon aria-hidden className="h-[13px] w-[13px] text-[color:var(--dim)]" />
    <span className="hidden sm:inline">{label}</span>
  </button>
)

function PageHeader({ path, above, actions, mark, title, lead, facts, boxed, tabs }: {
  /** The pages above this one. */
  path: Array<[string, string]>
  /** The line on top of the title. */
  above?: ReactNode
  actions?: ReactNode
  mark?: ReactNode
  title: string
  /** One line about it. */
  lead?: ReactNode
  facts?: ReactNode
  boxed?: boolean
  tabs: Tab[]
}) {
  return (
    <header>
      <div className="container pb-6 pt-4">
        {/* The buttons share the line above the title; on a phone, the path's. */}
        <div className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-[2ch]', CONTEXT)}>
          <nav aria-label="Percorso" className={cn('flex flex-wrap items-baseline gap-x-[1ch]', actions ? 'sm:col-span-2' : 'col-span-2')}>
            {path.map(([label, href]) => (
              <Fragment key={href}>
                <A quiet href={href}>{label}</A>
                <span aria-hidden className={DIM}>›</span>
              </Fragment>
            ))}
            <span aria-current="page" className={DIM}>{title}</span>
          </nav>
          {actions && <div className="col-start-2 row-start-1 flex gap-1.5 sm:row-start-2 sm:mt-4">{actions}</div>}
          {above && <div className="col-span-2 row-start-2 mt-4 flex flex-wrap gap-x-[2ch] sm:col-span-1">{above}</div>}
        </div>
        <h1 className={cn('font-semibold tracking-[-0.02em]', NAME, STRONG, above || actions ? 'mt-1.5' : 'mt-4')}>
          {mark && <span className="mr-3 inline-flex align-[-4px]">{mark}</span>}
          {title}
        </h1>
        {lead && <p className={cn('mt-1', READ)}>{lead}</p>}
        {facts && <div className={cn('mt-4', READ, boxed && BOX)}>{facts}</div>}
      </div>
      {tabs.length > 0 ? <Tabs tabs={tabs} /> : <div className="border-b border-[color:var(--line)]" />}
    </header>
  )
}

const MAX_TAGS = 3

/** Everything the shipped header shows, in its words. */
function OverviewHeader() {
  const page = datasets[useView().data]
  const { stats, tags } = page
  const facts: Array<[string, string]> = [
    ['Population', compact(page.population)],
    ...(stats
      ? ([
          ['Area', `${compact(stats.area)}km²`],
          ['Density', `${compact(stats.density)}/km²`],
          ['GDP/capita', `€${compact(stats.gdpPerCapita)}`],
          ['Unemployment', `${stats.unemploymentRate}%`],
          ['Poverty', `${stats.povertyRate}%`],
        ] as Array<[string, string]>)
      : []),
  ]
  return (
    <PageHeader
      path={[['Enti', '/entities']]}
      actions={
        <>
          <Action icon={Search} label="Search" />
          <Action icon={MessageCircle} label="Chat" />
          <Action icon={GitCompareArrows} label="Compare" />
          <Action icon={Gamepad2} label="Games" />
        </>
      }
      // eslint-disable-next-line @next/next/no-img-element
      mark={page.avatar && <img src={page.avatar} alt="" className="h-[26px] w-[26px] rounded-full object-cover" />}
      title={page.name}
      above={
        <>
          <span className="text-[color:var(--type)]">{page.type}</span>
          {tags.slice(0, MAX_TAGS).map((t) => (
            <span key={t.id} className="whitespace-nowrap"><span className={DIM}>#</span>{t.name.toLowerCase()}</span>
          ))}
          {tags.length > MAX_TAGS && (
            <span className={DIM} title={tags.slice(MAX_TAGS).map((t) => t.name).join(', ')}>+{tags.length - MAX_TAGS}</span>
          )}
        </>
      }
      tabs={page.sections.filter((s) => s.state !== 'empty').map((s) => ({ key: s.id, title: s.title, figure: s.figure }))}
      boxed
      facts={
        <Run>
          {facts.map(([name, value]) => <Named key={name} name={name}><span className={cn('font-medium', STRONG)}>{value}</span></Named>)}
          <Named name="Enti correlati:">
            {page.related.map((name, i) => <Fragment key={name}>{i > 0 && ', '}<A href="/entities">{name}</A></Fragment>)}
          </Named>
        </Run>
      }
    />
  )
}

function ProvisionsHeader() {
  const { data } = useView()
  const entity = datasets[data]
  const all = provisionLists[data]
  const active = all.filter((p) => p.status === 'active').length
  const roots = entity.provisions.roots.filter((r) => r.total > 0)
  return (
    <PageHeader
      path={[['Enti', '/entities'], [entity.name, `/entities/${entity.slug}`]]}
      title="Disposizioni"
      tabs={all.length > 0 ? [{ key: 'all', title: 'tutte', figure: all.length }, ...roots.map((r) => ({ key: r.key, title: r.title.toLowerCase(), figure: r.total }))] : []}
      facts={all.length > 0 ? (
        <Run>
          <Fact value={active}>attive</Fact>
          <Fact value={all.length - active}>di stato non noto</Fact>
          <Fact value={`${roots.length} su ${entity.provisions.roots.length}`}>aree coperte</Fact>
        </Run>
      ) : (
        <p>Non ne abbiamo ancora raccolte per {entity.name}.</p>
      )}
    />
  )
}

function ProvisionHeader() {
  const p = provisionPages[useView().data]
  return (
    <PageHeader
      path={[['Enti', '/entities'], ['Comune di Milano', '/entities/comune-di-milano'], ['Disposizioni', '/entities/comune-di-milano/provisions']]}
      mark={p.icon && <ProvisionIcon icon={p.icon} root={p.root && p.root.key} size={26} />}
      title={p.title}
      tabs={[
        ...(p.description ? [{ key: 'description', title: 'Descrizione' }] : []),
        ...(p.initiatives.length > 0 ? [{ key: 'initiatives', title: 'Iniziative', figure: p.initiatives.length }] : []),
        ...(p.table ? [{ key: 'data', title: 'Dati', figure: 1 }] : []),
        ...(p.sources.length > 0 ? [{ key: 'sources', title: 'Fonti', figure: p.sources.length }] : []),
        { key: 'discussions', title: 'Discussioni', figure: 0 },
      ]}
      lead={p.tagline}
      facts={<Run>
        {p.status === 'active' && <Fact value="attiva">{p.startsOn && `dal ${longDate(p.startsOn)}`}</Fact>}
        {p.parent && <Named name="parte di"><A href={p.parent.href}>{p.parent.title}</A></Named>}
        {p.root && <Named name="area"><A href={`/entities/comune-di-milano/provisions?category=${p.root.key}`}>{p.root.title.toLowerCase()}</A></Named>}
        {p.highlights.map((h) => <Named key={h.label} name={h.label.toLowerCase()}><span className={STRONG}>{h.value}</span></Named>)}
      </Run>}
    />
  )
}

// --- Sections ---

function Section({ section, children }: { section: SectionData; children: ReactNode }) {
  return (
    <section id={section.id} aria-label={section.title} className="container pb-12 pt-7">
      <div className="flex items-baseline justify-between gap-x-[2ch]">
        <h2 className={cn('font-semibold tracking-[-0.01em]', SECTION, STRONG)}>{section.title}</h2>
        {section.action && <A href={section.action.href}>Vedi tutti</A>}
      </div>
      {section.insight && (
        <div className={cn('mt-2.5 flex gap-x-[1ch]', READ, BOX)}>
          <Sparkles aria-label="Sintesi generata" className="mt-[5px] h-3.5 w-3.5 shrink-0 text-[color:var(--dim)]" />
          <MarkdownContent
            content={section.insight}
            className="[&_em]:not-italic [&_em]:text-[color:var(--strong)] [&_strong]:font-semibold [&_strong]:text-[color:var(--strong)]"
          />
        </div>
      )}
      {children}
    </section>
  )
}

/** A subsection: its title runs into its items, which wrap like words. */
function Part({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div className={cn('mt-5 flex flex-wrap items-baseline gap-x-[3ch]', READ)}>
      <h3 className={cn('font-semibold', STRONG)}>
        {title}
        {note && <span className={cn('ml-[1ch] font-normal', CONTEXT, DIM)}>{note}</span>}
      </h3>
      {children}
    </div>
  )
}

/** A cabinet member's icon, by the subject in their role: the choices of the shipped `executive-members`, which does not export them. */
const SUBJECTS: Array<[string[], LucideIcon]> = [
  [['istruzione'], GraduationCap],
  [['sicurezza'], Shield],
  [['mobilità'], Car],
  [['welfare'], Heart],
  [['casa', 'housing'], Home],
  [['finanz'], Wallet],
  [['sport'], Trophy],
  [['cultura'], Palette],
  [['ambiente'], Leaf],
  [['rigeneraz'], Building],
  [['turismo'], Plane],
  [['partecipazione'], Megaphone],
  [['decentramento'], MapIcon],
]
const memberIcon = (role: string, title = '') =>
  SUBJECTS.find(([words]) => words.some((w) => title.toLowerCase().includes(w)))?.[1] ?? (role === 'mayor' ? Crown : Building2)

/** A party's own color, moved toward the text's until it reads on the ground. */
const legible = (color: string) => `color-mix(in oklab, ${color} var(--mix), var(--strong))`

function Politics({ section, politics }: { section: SectionData; politics: NonNullable<EntityPage['politics']> }) {
  const { council, members, elections, nextElection } = politics
  const seats = council.reduce((n, p) => n + p.seats, 0)
  const countdown = formatTimeUntil(nextElection)
  return (
    <Section section={section}>
      <Part title="Consiglio comunale" note={`${seats} seggi, maggioranza ${Math.floor(seats / 2) + 1}`}>
        {council.map((p, i) => (
          <span key={p.party} className="flex items-center gap-x-[1ch]">
            <span>{p.party}</span>
            <span className={cn('font-medium', STRONG)}>{p.seats}</span>
            <span aria-hidden className="flex gap-[3px]">
              {Array.from({ length: p.seats }, (_, seat) => (
                <span key={seat} className="h-2 w-2 rounded-full" style={{ background: `var(--party-${i % 3})` }} />
              ))}
            </span>
          </span>
        ))}
      </Part>

      <Part title="Giunta comunale" note={`${members.length} membri`}>
        {members.map((m) => {
          const Icon = memberIcon(m.role, m.roleTitle)
          return (
            <span key={m.name} className="relative pl-[2.4ch]">
              <Icon aria-hidden className="absolute left-0 top-[5px] h-3.5 w-3.5 text-[color:var(--dim)]" />
              <span>
                <span className={STRONG}>{m.name}</span> <span className={cn(CONTEXT, DIM)}>{m.roleTitle}</span>
              </span>
            </span>
          )
        })}
      </Part>

      <Part title="Elezioni">
        <p className={cn(BOX, 'my-1.5 sm:my-0')}>
          <Vote aria-hidden className="mr-[0.8ch] inline h-3.5 w-3.5 align-[-2px] text-[color:var(--dim)]" />
          <span className={DIM}>Prossime elezioni</span> <span className={cn('font-medium', STRONG)}>{formatFullElectionDate(nextElection)}</span>{' '}
          <span className={cn('whitespace-nowrap', countdown.isNear ? 'text-[color:var(--near)]' : DIM)}>{countdown.text}</span>
        </p>
      </Part>
      <div className="mt-4 grid gap-x-10 gap-y-6 md:grid-cols-2 lg:grid-cols-3">
        {elections.map((e) => {
          const total = e.results.reduce((n, x) => n + x.percentage, 0)
          return (
            <div key={e.date}>
              <div className="flex justify-between">
                <span className={STRONG}>{formatElectionDate(e.date)}</span>
                {e.turnout && <span className={DIM}>Affluenza {e.turnout.toFixed(1)}%</span>}
              </div>
              <div aria-hidden className="my-1.5 flex h-1 gap-px overflow-hidden rounded-sm">
                {e.results.map((x) => (
                  <span key={x.candidate} style={{ width: `${(x.percentage / total) * 100}%`, background: legible(x.color) }} />
                ))}
              </div>
              {e.results.map((x) => (
                <div key={x.candidate} className={cn('flex items-baseline gap-x-[1ch]', READ)}>
                  <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: legible(x.color) }} />
                  <span className="min-w-0 flex-1 leading-[22px]">
                    <span className={STRONG}>{x.candidate}</span> <span className={cn(CONTEXT, DIM)}>{x.coalition}</span>
                  </span>
                  <span className={cn('font-medium', STRONG)}>{x.percentage.toFixed(1)}%</span>
                </div>
              ))}
            </div>
          )
        })}
      </div>
    </Section>
  )
}

function OverviewSections() {
  const page = datasets[useView().data]
  const politics = page.sections.find((s) => s.id === 'politics')!
  return page.politics ? <Politics section={politics} politics={page.politics} /> : null
}

export function ScaledHeader() {
  const { page, theme } = useView()
  useGeistMono()
  const colors = Object.fromEntries(Object.entries(COLORS[theme]).map(([name, value]) => [`--${name}`, value]))
  return (
    <div
      className="min-h-screen bg-[color:var(--ground)] text-[12px] leading-5 text-[color:var(--text)]"
      style={{ ...(colors as CSSProperties), colorScheme: theme.toLowerCase(), fontFamily: MONO }}
    >
      <SiteBar />
      {page === 'Overview' ? <><OverviewHeader /><OverviewSections /></> : page === 'Provisions' ? <ProvisionsHeader /> : <ProvisionHeader />}
    </div>
  )
}
