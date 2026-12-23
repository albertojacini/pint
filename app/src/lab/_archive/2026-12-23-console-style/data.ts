// Console style: three pages of the site, each in a full and an empty state.
//
// Overview (copied from the archived Entity layout question):
// - Full: provisions from the snapshot; politics, statistics and insights
//   copied by hand from the live page on 2026-12-22; Events INVENTED (the
//   seed's examples, moved 8 months later); finances from the seed.
// - Empty: Zona 1, an Entity with nothing but its name and population.
// Known contradictions, left as they are: the politics insight says 32 seats,
// the council 24; the finances insight says 7.2 billion, the figures 4.96.
//
// Provisions list: the whole snapshot, or nothing.
//
// Provision detail:
// - Full: Linea M4 from the snapshot. WRITTEN BY HAND, as the snapshot lacks
//   them: key data and the table of openings (both restate its description),
//   and the sources (titles and dates INVENTED, no addresses).
// - Empty: the longest title among the provisions with no description.
import snapshot from '@/fixtures/comune-di-milano.json'
import type { CouncilParty } from '@/components/administrations/council-dots'
import type { Election } from '@/components/administrations/election-cards'
import type { ExecutiveMember } from '@/components/administrations/executive-members'
import type { FinancialOverviewData } from '@/components/entities/financial-overview'
import type { ProvisionsSectionProps } from '@/components/provisions/provisions-section'
import type { InitiativeStatus } from '@/lib/domain/government'
import type { RecordSource } from '@/lib/domain/record-sources'
import type { ProvisionIconSpec } from '@/lib/icons/spec'

export type SectionId = 'politics' | 'administration' | 'financials' | 'events' | 'performance' | 'community'

export type EntityEvent = { id: string; title: string; type: string; date: string }

export type Section = {
  id: SectionId
  title: string
  /** One line saying what is in the section, computed from its data. */
  finding?: string
  /** The same, as one short figure. */
  figure?: string
  /** The written summary (markdown). */
  insight?: string
  action?: { label: string; href: string }
  /** full: it has data. text: only the insight. empty: neither. */
  state: 'full' | 'text' | 'empty'
}

export type EntityPage = {
  id: string
  slug: string
  name: string
  type: 'city' | 'district'
  avatar?: string
  tags: Array<{ id: string; name: string }>
  population: number
  stats: { area: number; density: number; gdpPerCapita: number; unemploymentRate: number; povertyRate: number } | null
  related: string[]
  politics?: {
    council: CouncilParty[]
    members: ExecutiveMember[]
    nextElection: string
    elections: Election[]
  }
  provisions: ProvisionsSectionProps
  financials?: FinancialOverviewData
  events: EntityEvent[]
  /** In page order, every one of them, whatever its state. */
  sections: Section[]
}

// --- Provisions, from the snapshot ---

type Category = { key: string; parent: string | null; title: string }
const categories = snapshot.categories as Category[]
const base = '/entities/comune-di-milano'

/** From the root down to the Category itself. */
const pathOf = (key: string) => {
  const path: string[] = []
  for (let c = categories.find((x) => x.key === key); c; c = categories.find((x) => x.key === c!.parent)) path.unshift(c.key)
  return path
}

const rootsWith = (keys: string[]): ProvisionsSectionProps['roots'] =>
  categories
    .filter((c) => c.parent === null)
    .map((root) => {
      const areas = categories
        .filter((c) => c.parent === root.key)
        .map((a) => ({
          key: a.key,
          title: a.title,
          count: keys.filter((k) => pathOf(k)[1] === a.key).length,
          href: `${base}/provisions?category=${a.key}`,
        }))
        .filter((a) => a.count > 0)
        .sort((a, b) => b.count - a.count)
      const total = keys.filter((k) => pathOf(k)[0] === root.key).length
      return { key: root.key, title: root.title, total, href: `${base}/provisions?category=${root.key}`, areas }
    })

const placed = snapshot.provisions.filter((p) => p.category)
const item = (p: { slug: string; title: string; category: string | null }, date?: string | null) => ({
  key: p.slug,
  title: p.title,
  href: `${base}/provisions/${p.slug}`,
  root: p.category ? pathOf(p.category)[0] : null,
  ...(date ? { value: date.slice(0, 4), hint: date } : {}),
})

const milanoProvisions: ProvisionsSectionProps = {
  title: 'Disposizioni',
  total: snapshot.provisions.length,
  roots: rootsWith(placed.map((p) => p.category!)),
  lists: [
    { key: 'relevant', title: 'Più rilevanti', items: placed.slice(0, 6).map((p) => item(p)) },
    {
      key: 'recent',
      title: 'Recenti',
      items: placed
        .filter((p) => p.startsOn)
        .sort((a, b) => b.startsOn!.localeCompare(a.startsOn!))
        .slice(0, 6)
        .map((p) => item(p, p.startsOn)),
    },
    {
      key: 'upcoming',
      title: 'In arrivo',
      items: snapshot.initiatives
        .filter((i) => i.targetOn && i.status !== 'delivered')
        .map((i) => item(i, i.targetOn)),
    },
  ],
}

// --- Politics, from the page ---

const councilor = (name: string, roleTitle: string): ExecutiveMember => ({ name, role: 'councilor', roleTitle })
const result = (candidate: string, coalition: string, percentage: number, color: string) => ({ candidate, coalition, percentage, color })

const politics: EntityPage['politics'] = {
  council: [
    { party: 'PD', seats: 24 },
    { party: 'FdI', seats: 18 },
    { party: 'Lega', seats: 6 },
  ],
  members: [
    { name: 'Giuseppe Sala', role: 'mayor', roleTitle: 'Sindaco' },
    councilor('Anna Scavuzzo', 'Istruzione'),
    councilor('Guido Bardelli', 'Casa'),
    councilor('Lamberto Bertolé', 'Welfare e Salute'),
    councilor('Alessia Cappello', 'Sviluppo Economico e Politiche del Lavoro'),
    councilor('Arianna Censi', 'Mobilità'),
    councilor('Emmanuel Conte', 'Risorse Finanziarie, Economiche e Patrimoniali'),
    councilor('Elena Grandi', 'Ambiente e Verde'),
    councilor('Marco Granelli', 'Sicurezza'),
    councilor('Martina Riva', 'Sport, Turismo e Politiche Giovanili'),
    councilor('Gaia Romani', 'Decentramento, Quartieri e Partecipazione, Servizi Civici e Generali'),
    councilor('Tommaso Sacchi', 'Cultura'),
    councilor('Giancarlo Tancredi', 'Rigenerazione Urbana'),
    councilor('Roberta Guaineri', 'Councilor for Tourism'),
    councilor('Pierfrancesco Maran', 'Councilor for Urban Planning'),
    councilor('Gabriele Rabaiotti', 'Councilor for Social Housing'),
  ],
  nextElection: '2027-03-15',
  elections: [
    {
      date: '2021-10-03',
      turnout: 67.6,
      results: [
        result('Sala', 'Centro-Sinistra', 57.7, '#d32f2f'),
        result('Bernardo', 'Centro-Destra', 32.0, '#1b5e20'),
        result('Paragone', 'Paragone', 3.0, '#7b1fa2'),
        result('Pavone', 'Movimento 5 Stelle', 2.7, '#fbc02d'),
        result('Mariani', 'Mariani', 1.6, '#00acc1'),
      ],
    },
    {
      date: '2016-06-05',
      turnout: 67.6,
      results: [
        result('Sala', 'Centro-Sinistra', 41.7, '#d32f2f'),
        result('Parisi', 'Centro-Destra', 40.8, '#1b5e20'),
        result('Corrado', 'Movimento 5 Stelle', 10.1, '#fbc02d'),
        result('Rizzo', 'Milano in Comune', 3.6, '#e91e63'),
        result('Cappato', 'Radicali Federalisti Laici Ecologisti', 1.9, '#009688'),
        result('Mardegan', 'Movimento 5 Stelle', 1.1, '#fbc02d'),
      ],
    },
    {
      date: '2011-05-15',
      turnout: 67.6,
      results: [
        result('Pisapia', 'Centro-Sinistra', 48.0, '#d32f2f'),
        result('Moratti', 'Centro-Destra', 41.6, '#1b5e20'),
        result('Palmeri', 'Palmeri', 5.5, '#ff5722'),
        result('Calise', 'Movimento 5 Stelle', 3.2, '#fbc02d'),
        result('Pagliarini', 'Pagliarini', 0.6, '#795548'),
      ],
    },
  ],
}

// --- Finances, from the seed (milano-financial-overview.csv), € million ---

const REVENUE = ['Entrate tributarie', 'Extra tributarie', 'Trasferimenti', 'Conto capitale', 'Altre entrate']
const EXPENSE = ['Spese correnti', 'Spese in conto capitale', 'Conto terzi', 'Altre spese']
const financials: FinancialOverviewData = {
  currency: 'EUR',
  unit: 'million',
  years: [
    [2016, 1180, 1020, 360, 380, 520, 2280, 820, 480, 160],
    [2017, 1220, 1080, 380, 410, 550, 2370, 900, 500, 165],
    [2018, 1270, 1150, 400, 440, 580, 2460, 980, 520, 170],
    [2019, 1330, 1230, 420, 470, 610, 2560, 1060, 540, 175],
    [2020, 1250, 1050, 450, 350, 560, 2500, 850, 480, 180],
    [2021, 1320, 1200, 470, 450, 640, 2620, 1200, 530, 185],
    [2022, 1400, 1330, 490, 520, 720, 2790, 1550, 580, 195],
    [2023, 1471.9, 1452.9, 518.7, 574.27, 834.06, 2976.96, 1968.05, 623.67, 211.65],
    [2024, 1535.37, 1685.8, 619.63, 413.15, 706.76, 3123.96, 2112.45, 357.16, 348.28],
    [2025, 1500.85, 1635.38, 708.74, 3582.78, 1560.97, 3711.02, 3874.97, 375.24, 1247.67],
  ].map(([year, ...amounts]) => ({
    year,
    type: year === 2025 ? ('forecast' as const) : ('actual' as const),
    items: [...REVENUE, ...EXPENSE].map((label, i) => ({
      type: i < REVENUE.length ? ('revenue' as const) : ('expense' as const),
      amount: amounts[i],
      label,
    })),
  })),
}

/** Revenue or expenses of a year, in € million. */
export const totalOf = (f: FinancialOverviewData, year: number, type: 'revenue' | 'expense') =>
  f.years
    .find((y) => y.year === year)!
    .items.filter((i) => i.type === type)
    .reduce((n, i) => n + i.amount, 0)

// --- Events: the seed's, 8 months later ---

const events: EntityEvent[] = (
  [
    ['2025-11-05', 'appointment', 'Nomina nuovo assessore alla mobilità'],
    ['2025-11-12', 'court_ruling', 'Sentenza TAR su limiti Area B'],
    ['2025-12-08', 'regulation_update', 'Approvazione regolamento piste ciclabili'],
    ['2025-12-22', 'project_launch', 'Avvio cantiere Metro Linea 6'],
    ['2026-01-05', 'service_change', 'Aumento frequenze ATM linee di superficie'],
    ['2026-01-20', 'citizen_petition', 'Petizione cittadina per zona 30 in centro'],
    ['2026-02-02', 'contract_award', 'Bando ATM per 200 bus elettrici'],
    ['2026-02-28', 'emergency_declaration', 'Dichiarazione emergenza caldo urbano'],
    ['2026-03-10', 'contract_award', 'Aggiudicazione appalto riqualificazione Navigli'],
    ['2026-03-25', 'regulation_update', 'Revisione tariffe sosta su strada'],
    ['2026-04-14', 'partnership_agreement', 'Accordo Regione-Comune su qualità aria'],
    ['2026-05-08', 'service_change', 'Apertura nuova pista ciclabile Loreto-Sesto'],
    ['2026-05-22', 'regulation_update', 'Consiglio comunale approva piano dehors 2026'],
    ['2026-06-01', 'regulation_update', 'Estensione divieto Euro 3 benzina ad Area B'],
    ['2026-06-15', 'protest', 'Protesta trasportatori per restrizioni Area B'],
    ['2026-07-03', 'funding_decision', 'Stanziamento fondi riforestazione urbana'],
    ['2026-07-18', 'plan_adoption', 'Adozione piano urbanistico zona Bovisa'],
    ['2026-08-05', 'policy_review', 'Revisione policy di risposta alle crisi'],
    ['2026-08-18', 'budget_approval', 'Approvazione bilancio previsionale 2026'],
    ['2026-09-01', 'regulation_update', 'Estensione Area C al weekend'],
    ['2026-09-15', 'administrative_reform', 'Riforma amministrativa zone municipali'],
    ['2026-10-10', 'service_change', 'Lancio piattaforma digitale partecipazione'],
    ['2026-10-20', 'bill_proposal', 'Proposta di legge regionale su ZTL metropolitane'],
    ['2026-11-03', 'service_change', 'Inaugurazione stazione Metro M4 Linate'],
    ['2026-11-15', 'public_consultation', 'Consultazione piano clima 2030'],
    ['2026-11-28', 'funding_decision', 'Variazione di bilancio per emergenza maltempo'],
  ] as const
)
  .map(([date, type, title]) => ({ id: date, date, type, title }))
  .reverse()

// Hand-picked: relevance is not in the seed.
const RELEVANT = ['2026-09-01', '2025-12-22', '2026-07-18', '2026-08-18', '2026-06-01', '2025-11-12']
export const relevantEvents = (all: EntityEvent[]) => all.filter((e) => RELEVANT.includes(e.id))

// --- The sections, and what each one says ---

const day = (date: string) => new Date(date).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const billions = (millions: number) => (millions / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1, minimumFractionDigits: 1 })

type Insights = Partial<Record<SectionId, string>>

function sectionsOf(page: Omit<EntityPage, 'sections'>, insights: Insights): Section[] {
  const { politics, provisions, financials, events } = page
  const areas = provisions.roots.filter((r) => r.total > 0).length
  const mayor = politics?.members.find((m) => m.role === 'mayor')
  const thisYear = events.filter((e) => e.date.startsWith('2026')).length
  const withData: Array<Omit<Section, 'state' | 'insight'> & { has: boolean }> = [
    {
      id: 'politics',
      title: 'Politica',
      has: !!politics,
      ...(politics && {
        finding: `${mayor!.name} sindaco dal ${politics.elections[0].date.slice(0, 4)}, si vota il ${day(politics.nextElection)} ${politics.nextElection.slice(0, 4)}`,
        figure: `${politics.council.reduce((n, p) => n + p.seats, 0)} seggi`,
        action: { label: 'Tutte le amministrazioni', href: `${base}/ad` },
      }),
    },
    {
      id: 'administration',
      title: 'Amministrazione',
      has: provisions.total > 0,
      ...(provisions.total > 0 && {
        finding: `${provisions.total} disposizioni, in ${areas} aree su ${provisions.roots.length}`,
        figure: `${provisions.total}`,
        action: { label: 'Tutte le disposizioni', href: `${base}/provisions` },
      }),
    },
    {
      id: 'financials',
      title: 'Finanze',
      has: !!financials,
      ...(financials && {
        finding: `${billions(totalOf(financials, 2024, 'revenue'))} miliardi di entrate e ${billions(totalOf(financials, 2024, 'expense'))} di spese nel 2024`,
        figure: `€${billions(totalOf(financials, 2024, 'revenue'))} mld`,
      }),
    },
    {
      id: 'events',
      title: 'Eventi',
      has: events.length > 0,
      ...(events.length > 0 && {
        finding: `${thisYear} nel 2026, l'ultimo il ${day(events[0].date)}`,
        figure: `${thisYear}`,
        action: { label: 'Tutti gli eventi', href: `${base}/events` },
      }),
    },
    { id: 'performance', title: 'Indicatori di performance', has: false },
    { id: 'community', title: 'Comunità Pint', has: false },
  ]
  return withData.map(({ has, ...section }) => ({
    ...section,
    insight: insights[section.id],
    state: has ? 'full' : insights[section.id] ? 'text' : 'empty',
  }))
}

const page = (fields: Omit<EntityPage, 'sections'>, insights: Insights): EntityPage => ({
  ...fields,
  sections: sectionsOf(fields, insights),
})

const milano: Omit<EntityPage, 'sections'> = {
  id: 'd682',
  slug: 'comune-di-milano',
  name: 'Comune di Milano',
  type: 'city',
  avatar: 'https://hodzpmwkvbmdvypumxgo.supabase.co/storage/v1/object/public/avatars/entities/comune-di-milano.png',
  tags: ['congestion charge', 'low emission zone', 'urban food policy', 'tag 4', 'tag 5'].map((name) => ({ id: name, name })),
  population: 1500000,
  stats: { area: 181.8, density: 8200, gdpPerCapita: 49500, unemploymentRate: 5.8, povertyRate: 12 },
  related: ['Repubblica Italiana', 'Regione Lombardia', 'Zona 1'],
  politics,
  provisions: milanoProvisions,
  events: [],
}

const liveInsights: Insights = {
  politics:
    "Milano è governata da una **coalizione di centrosinistra** dal 2011. L'attuale sindaco *Giuseppe Sala* è al secondo mandato (2021-2026), con una maggioranza solida in consiglio comunale di **32 seggi su 48**.",
  administration:
    "L'amministrazione gestisce oltre **160 provvedimenti attivi** che coprono mobilità, urbanistica, fiscalità locale e servizi sociali. Il focus principale del mandato è su *transizione ecologica* e *digitalizzazione dei servizi*.",
  events:
    "Nel 2024 Milano ha registrato oltre **85 eventi** normativi e istituzionali significativi, tra cui l'approvazione del nuovo *PGT* e l'aggiornamento delle tariffe di *Area C*.",
  performance:
    "Milano si conferma al **1° posto in Italia** per innovazione e attrattività economica (ICity Rank 2024). Punti critici: qualità dell'aria (*PM10* ancora sopra i limiti UE) e costo della vita in crescita del *+8%* in 3 anni.",
  community:
    'Milano è una delle città italiane più attive nella **partecipazione civica**, con oltre *1.400 associazioni* registrate e un tasso di affluenza elettorale del **55%** alle comunali 2021. I Municipi gestiscono bilanci partecipativi per progetti locali.',
}

export const datasets = {
  Full: page(
    { ...milano, financials, events },
    {
      ...liveInsights,
      financials:
        'Il bilancio 2024 ha raggiunto **€7,2 miliardi** di entrate, in crescita del *+4,3%* rispetto al 2023. Le entrate tributarie rappresentano il 38% del totale. La città mantiene un avanzo di bilancio positivo dal 2015.',
    }
  ),
  Empty: page(
    {
      id: 'zona1',
      slug: 'zona-1',
      name: 'Zona 1',
      type: 'district',
      tags: [],
      population: 100000,
      stats: null,
      related: ['Comune di Milano'],
      provisions: { title: 'Disposizioni', total: 0, roots: rootsWith([]), lists: [] },
      events: [],
    },
    {}
  ),
}
export type DatasetName = keyof typeof datasets

// --- Provisions list ---

export type ProvisionRow = {
  slug: string
  title: string
  tagline: string | null
  href: string
  /** Its root Category. */
  root: { key: string; title: string } | null
  /** Its own Category, the most specific one. */
  area: string | null
  status: string | null
  startsOn: string | null
  endsOn: string | null
  icon: ProvisionIconSpec | null
}

const titleOf = (key: string) => categories.find((c) => c.key === key)!.title

const rows: ProvisionRow[] = snapshot.provisions
  .map((p) => {
    const root = p.category ? pathOf(p.category)[0] : null
    return {
      slug: p.slug,
      title: p.title,
      tagline: p.tagline,
      href: `${base}/provisions/${p.slug}`,
      root: root ? { key: root, title: titleOf(root) } : null,
      area: p.category && titleOf(p.category),
      status: p.status,
      startsOn: p.startsOn,
      endsOn: p.endsOn,
      icon: p.icon as ProvisionIconSpec | null,
    }
  })
  .sort((a, b) => a.title.localeCompare(b.title, 'it'))

export const provisionLists: Record<DatasetName, ProvisionRow[]> = { Full: rows, Empty: [] }

// --- Provision detail ---

export type ProvisionPage = ProvisionRow & {
  description: string | null
  parent: { title: string; href: string } | null
  initiatives: Array<{
    slug: string
    title: string
    tagline: string | null
    status: InitiativeStatus | null
    effect: 'creates' | 'changes' | 'ends'
    targetOn: string | null
    endedOn: string | null
  }>
  highlights: Array<{ label: string; value: string }>
  table: { title: string; description: string; notes: string; headers: string[]; rows: string[][] } | null
  sources: RecordSource[]
}

const provisionPage = (slug: string, extra: Partial<ProvisionPage> = {}): ProvisionPage => {
  const p = snapshot.provisions.find((x) => x.slug === slug)!
  const parent = snapshot.provisions.find((x) => x.slug === p.parent)
  return {
    ...rows.find((r) => r.slug === slug)!,
    description: p.description,
    parent: parent ? { title: parent.title, href: `${base}/provisions/${parent.slug}` } : null,
    initiatives: snapshot.initiatives.flatMap((i) => {
      const target = (i.targets as Array<{ provision: string; effect: string }>).find((t) => t.provision === slug)
      return target
        ? [
            {
              slug: i.slug,
              title: i.title,
              tagline: i.tagline,
              status: i.status as InitiativeStatus | null,
              effect: target.effect as 'creates' | 'changes' | 'ends',
              targetOn: i.targetOn,
              endedOn: i.endedOn,
            },
          ]
        : []
    }),
    highlights: [],
    table: null,
    sources: [],
    ...extra,
  }
}

const bare = snapshot.provisions
  .filter((p) => !p.description)
  .sort((a, b) => b.title.length - a.title.length)[0]

export const provisionPages: Record<DatasetName, ProvisionPage> = {
  Full: provisionPage('linea-m4', {
    highlights: [
      { label: 'Lunghezza', value: 'circa 15 km' },
      { label: 'Stazioni', value: '21' },
      { label: 'Guida', value: 'automatica' },
    ],
    table: {
      title: 'Aperture della linea',
      description: 'Le tre tratte, nell’ordine in cui sono entrate in servizio.',
      notes: 'Completo fino a dicembre 2026.',
      headers: ['Data', 'Tratta aperta'],
      rows: [
        ['26/11/2022', 'Linate–Dateo'],
        ['04/07/2023', 'Dateo–San Babila'],
        ['12/10/2024', 'San Babila–San Cristoforo'],
      ],
    },
    sources: [
      { id: 's1', title: 'Linea M4: scheda dell’opera', url: null, publisher: 'Comune di Milano', fetchedOn: '2026-12-15' },
      { id: 's2', title: 'Programma triennale delle opere pubbliche 2027-2029, elenco annuale e schede degli interventi', url: null, publisher: 'Comune di Milano', fetchedOn: '2026-12-15' },
    ],
  }),
  Empty: provisionPage(bare.slug),
}
