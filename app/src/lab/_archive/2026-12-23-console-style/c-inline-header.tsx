export const idea = 'Only the header, closer to a code editor than to a terminal: tinted greys, soft highlights, and all that the shipped header says, run inline in four lines.'

import { Fragment, useState, type CSSProperties, type ReactNode } from 'react'
import { Gamepad2, GitCompareArrows, MessageCircle, Search, type LucideIcon } from 'lucide-react'
import { ProvisionIcon } from '@/components/provisions/provision-icon'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/cn'
import { datasets, provisionLists, provisionPages } from './data'
import { setView, useView, type Theme } from './frame'
import { MONO, useGeistMono } from './shared'

const COLORS: Record<Theme, Record<string, string>> = {
  Light: { ground: '#f8f8fb', bar: '#f0f0f5', line: '#dddee8', strong: '#23242f', text: '#4a4c5e', dim: '#686b80', link: '#4050bd', type: '#0f766a', tint: '#e2e5f8' },
  Dark: { ground: '#1b1c24', bar: '#21222c', line: '#31333f', strong: '#ecedf4', text: '#bcbecd', dim: '#8f92a6', link: '#a5b1f7', type: '#6fcabb', tint: '#30365a' },
}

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
      <nav aria-label="Sezioni" className="container no-scrollbar flex gap-x-[1ch] overflow-x-auto whitespace-nowrap pb-[7px]">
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

function PageHeader({ path, actions, mark, title, beside, tabs, children }: {
  /** The pages above this one. */
  path: Array<[string, string]>
  actions?: ReactNode
  mark?: ReactNode
  title: string
  /** After the title, on its line. */
  beside?: ReactNode
  tabs: Tab[]
  children: ReactNode
}) {
  return (
    <header>
      <div className="container space-y-[3px] pb-3 pt-2.5">
        <div className="flex min-h-[26px] items-start justify-between gap-x-[2ch]">
          <nav aria-label="Percorso" className="flex flex-wrap items-baseline gap-x-[1ch] py-0.5">
            {path.map(([label, href]) => (
              <Fragment key={href}>
                <A quiet href={href}>{label}</A>
                <span aria-hidden className={DIM}>›</span>
              </Fragment>
            ))}
            <span aria-current="page" className={DIM}>{title}</span>
          </nav>
          {actions && <div className="flex shrink-0 gap-1.5">{actions}</div>}
        </div>
        <div className="flex flex-wrap items-baseline gap-x-[2ch]">
          <h1 className={cn('text-[17px] font-semibold leading-7', STRONG)}>
            {mark && <span className="mr-[1ch] inline-flex align-[-4px]">{mark}</span>}
            {title}
          </h1>
          {beside}
        </div>
        {children}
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
      mark={page.avatar && <img src={page.avatar} alt="" className="h-5 w-5 rounded-full object-cover" />}
      title={page.name}
      beside={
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
    >
      <Run>
        {facts.map(([name, value]) => <Named key={name} name={name}><span className={STRONG}>{value}</span></Named>)}
      </Run>
      <div>
        <Named name="Enti correlati:">
          {page.related.map((name, i) => <Fragment key={name}>{i > 0 && ', '}<A href="/entities">{name}</A></Fragment>)}
        </Named>
      </div>
    </PageHeader>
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
    >
      {all.length > 0 ? (
        <Run>
          <Fact value={active}>attive</Fact>
          <Fact value={all.length - active}>di stato non noto</Fact>
          <Fact value={`${roots.length} su ${entity.provisions.roots.length}`}>aree coperte</Fact>
        </Run>
      ) : (
        <p>Non ne abbiamo ancora raccolte per {entity.name}.</p>
      )}
    </PageHeader>
  )
}

function ProvisionHeader() {
  const p = provisionPages[useView().data]
  return (
    <PageHeader
      path={[['Enti', '/entities'], ['Comune di Milano', '/entities/comune-di-milano'], ['Disposizioni', '/entities/comune-di-milano/provisions']]}
      mark={p.icon && <ProvisionIcon icon={p.icon} root={p.root && p.root.key} size={20} />}
      title={p.title}
      tabs={[
        ...(p.description ? [{ key: 'description', title: 'Descrizione' }] : []),
        ...(p.initiatives.length > 0 ? [{ key: 'initiatives', title: 'Iniziative', figure: p.initiatives.length }] : []),
        ...(p.table ? [{ key: 'data', title: 'Dati', figure: 1 }] : []),
        ...(p.sources.length > 0 ? [{ key: 'sources', title: 'Fonti', figure: p.sources.length }] : []),
        { key: 'discussions', title: 'Discussioni', figure: 0 },
      ]}
    >
      {p.tagline && <p>{p.tagline}</p>}
      <Run>
        {p.status === 'active' && <Fact value="attiva">{p.startsOn && `dal ${longDate(p.startsOn)}`}</Fact>}
        {p.parent && <Named name="parte di"><A href={p.parent.href}>{p.parent.title}</A></Named>}
        {p.root && <Named name="area"><A href={`/entities/comune-di-milano/provisions?category=${p.root.key}`}>{p.root.title.toLowerCase()}</A></Named>}
        {p.highlights.map((h) => <Named key={h.label} name={h.label.toLowerCase()}><span className={STRONG}>{h.value}</span></Named>)}
      </Run>
    </PageHeader>
  )
}

export function InlineHeader() {
  const { page, theme } = useView()
  useGeistMono()
  const colors = Object.fromEntries(Object.entries(COLORS[theme]).map(([name, value]) => [`--${name}`, value]))
  return (
    <div
      className="min-h-screen bg-[color:var(--ground)] text-[12.5px] leading-[22px] text-[color:var(--text)]"
      style={{ ...(colors as CSSProperties), colorScheme: theme.toLowerCase(), fontFamily: MONO }}
    >
      <SiteBar />
      {page === 'Overview' ? <OverviewHeader /> : page === 'Provisions' ? <ProvisionsHeader /> : <ProvisionHeader />}
    </div>
  )
}
