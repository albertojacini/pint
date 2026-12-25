// The Entity overview's Initiatives section, designed for the data Pint will
// have once Enrichment has described every Initiative, not for what prod holds.
//
// Real: the titles, taglines and Categories of Milano's 151 Initiatives, and
// every status, date, cost and target the snapshot already has.
// Invented: every field the snapshot lacks (status, dates, costs, the
// launching Administration, targets), filled by a seeded generator so the
// result never changes between builds; all relevance scores (no pipeline
// assigns them yet); the dates and costs in KNOWN, which are plausible, not
// researched; the two Albertini terms before 2006; the whole "Large city" set
// beyond Milano's 151.
import snapshot from '@/fixtures/comune-di-milano.json'

export const TODAY = '2026-12-23'

export type Status = 'announced' | 'planned' | 'in_progress' | 'delivered' | 'dropped'
export type Effect = 'creates' | 'changes' | 'ends'

export type Initiative = {
  slug: string
  title: string
  tagline: string | null
  status: Status | null
  /** 1–10. */
  relevance: number | null
  /** The key of its Category, and of its root Category. */
  category: string
  root: string
  /** Index in the section's administrations: the one that launched it. */
  administration: number | null
  firstNamedOn: string | null
  startedOn: string | null
  targetOn: string | null
  endedOn: string | null
  plannedCost: number | null
  actualCost: number | null
  targets: Array<{ title: string; effect: Effect }>
}

export type Administration = {
  /** How a term is called on the timeline: its mayor. */
  label: string
  termStart: string
  /** Null while in office. */
  termEnd: string | null
}

export type Root = { key: string; title: string }

export type Section = {
  today: string
  administrations: Administration[]
  /** Every root Category, in the tree's order. */
  roots: Root[]
  initiatives: Initiative[]
}

// ── Categories ───────────────────────────────────────────────────────

export type Category = { key: string; parent: string | null; title: string }
export const categories = snapshot.categories as Category[]
const roots: Root[] = categories.filter((c) => c.parent === null).map(({ key, title }) => ({ key, title }))

const rootOf = (key: string) => {
  let c = categories.find((x) => x.key === key)!
  while (c.parent) c = categories.find((x) => x.key === c.parent)!
  return c.key
}

// ── Administrations ──────────────────────────────────────────────────

const administrations: Administration[] = [
  // Invented: not in the snapshot.
  { label: 'Albertini', termStart: '1997-05-12', termEnd: '2001-05-28' },
  { label: 'Albertini', termStart: '2001-05-28', termEnd: '2006-05-29' },
  // The snapshot's four, called by their mayor.
  ...['Moratti', 'Pisapia', 'Sala', 'Sala'].map((label, i) => ({
    label,
    termStart: snapshot.administrations[i].termStart,
    termEnd: snapshot.administrations[i].termEnd,
  })),
]

const inOffice = (on: string) => {
  const i = administrations.findIndex((a) => a.termStart <= on && (a.termEnd === null || on < a.termEnd))
  return i < 0 ? null : i
}

// ── A seeded generator ───────────────────────────────────────────────

function seeded(seed: string) {
  let h = 1779033703
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
  let a = h >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    between: (lo: number, hi: number) => lo + next() * (hi - lo),
    pick: <T,>(xs: T[]) => xs[Math.floor(next() * xs.length)],
    weighted: <T,>(xs: Array<[T, number]>) => {
      let r = next() * xs.reduce((n, [, w]) => n + w, 0)
      for (const [x, w] of xs) if ((r -= w) < 0) return x
      return xs[0][0]
    },
  }
}

/** A date as a year with a fraction, and back. */
export const toYear = (iso: string) => {
  const d = new Date(iso)
  const y = d.getUTCFullYear()
  return y + (d.getTime() - Date.UTC(y, 0, 1)) / (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1))
}
const toIso = (year: number) => {
  const y = Math.floor(year)
  return new Date(Date.UTC(y, 0, 1) + (year - y) * (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1))).toISOString().slice(0, 10)
}
const NOW = toYear(TODAY)

// ── Filling what the snapshot lacks ──────────────────────────────────

/** How long an effort of a Category takes, in years, and what the Entity pays for it, in euro. */
const SCALE: Record<string, { years: [number, number]; cost: [number, number] }> = {
  metro: { years: [5, 10], cost: [40e6, 500e6] },
  'urban-regeneration': { years: [6, 13], cost: [5e6, 120e6] },
  'surface-networks': { years: [2, 6], cost: [8e6, 150e6] },
  'public-housing': { years: [1.5, 4], cost: [0.8e6, 15e6] },
  'roads-and-streets': { years: [1, 4], cost: [0.5e6, 20e6] },
  cycling: { years: [1, 3], cost: [0.3e6, 6e6] },
  'public-space': { years: [1, 3], cost: [0.4e6, 9e6] },
}
const DEFAULT_SCALE = { years: [1.5, 5] as [number, number], cost: [0.2e6, 30e6] as [number, number] }

type Known = Partial<Pick<Initiative, 'status' | 'relevance' | 'firstNamedOn' | 'startedOn' | 'targetOn' | 'endedOn' | 'plannedCost' | 'actualCost'>>

// The efforts everybody in Milano knows, by title: their relevance, and dates
// and costs close enough to the real ones to judge the design on.
const KNOWN: Record<string, Known> = {
  'Nuova linea M4': { relevance: 10, firstNamedOn: '2005-06-01', startedOn: '2012-03-01', targetOn: '2015-05-01', plannedCost: 400e6, actualCost: 520e6 },
  'Nuova linea M5': { relevance: 9, firstNamedOn: '2001-09-01', plannedCost: 230e6, actualCost: 250e6 },
  'Nuovo Stadio San Siro': { relevance: 10, status: 'in_progress', firstNamedOn: '2019-07-10', startedOn: '2019-09-24', targetOn: '2030-12-31' },
  'Rigenerazione degli scali ferroviari': { relevance: 9, status: 'in_progress', firstNamedOn: '2016-11-01', startedOn: '2017-06-23', targetOn: '2030-12-31', plannedCost: 50e6, actualCost: 21e6 },
  "Rigenerazione dell'area ex Expo (MIND)": { relevance: 8, status: 'in_progress', startedOn: '2017-11-01', targetOn: '2029-12-31' },
  'Prolungamento M1 a Monza Bettola': { relevance: 8, targetOn: '2015-04-30', actualCost: 31e6 },
  'Prolungamento M1 a Baggio': { relevance: 8, firstNamedOn: '2016-03-01', targetOn: '2031-06-30', plannedCost: 120e6, actualCost: 4e6 },
  'Revisione del Piano di Governo del Territorio': { relevance: 8, status: 'in_progress', startedOn: '2023-03-01', targetOn: '2025-12-31', plannedCost: 2e6, actualCost: 2.4e6 },
  'Recupero degli alloggi popolari sfitti': { relevance: 8, status: 'in_progress', startedOn: '2022-05-01', targetOn: '2027-12-31', plannedCost: 90e6, actualCost: 48e6 },
  'Rinnovo della flotta bus': { relevance: 7, startedOn: '2018-01-15', targetOn: '2030-12-31', plannedCost: 250e6, actualCost: 140e6 },
  'Riqualificazione di piazzale Loreto': { relevance: 8, status: 'dropped', firstNamedOn: '2020-11-01', startedOn: '2021-05-20', targetOn: '2026-02-01', endedOn: '2025-07-15', plannedCost: 12e6, actualCost: 1.5e6 },
  'Prolungamento M3 a Comasina': { relevance: 6, startedOn: '2005-02-01', targetOn: '2009-06-30' },
  'Prolungamento M2 ad Assago': { relevance: 5, startedOn: '2006-04-01', targetOn: '2009-12-31' },
  'Ciclovie urbane PNRR': { relevance: 6, startedOn: '2022-03-01' },
  'Riqualificazione di corso Buenos Aires': { relevance: 6, targetOn: '2026-09-30' },
  'Metrotranvia Interquartiere Nord': { relevance: 6 },
  'Rilascio di nuove licenze taxi': { relevance: 6, targetOn: '2025-12-31' },
  'Nuovo Regolamento edilizio': { relevance: 6 },
  'Nuova linea M6': { relevance: 7 },
  'Prolungamento M5 a Monza': { relevance: 7 },
}

type Raw = {
  slug: string
  title: string
  tagline: string | null
  status: Status | null
  category: string
  startedOn: string | null
  targetOn: string | null
  endedOn: string | null
  firstNamedOn: string | null
  plannedCost: number | null
  actualCost: number | null
  targets: Array<{ title: string; effect: Effect }>
}

const provisionTitle = new Map(snapshot.provisions.map((p) => [p.slug, p.title]))
const provisionsByRoot = new Map<string, string[]>()
for (const p of snapshot.provisions) {
  if (!p.category) continue
  const root = rootOf(p.category)
  provisionsByRoot.set(root, [...(provisionsByRoot.get(root) ?? []), p.title])
}

/** statuses: how an Initiative with no status is likely to stand; from: the earliest year an effort may have started. */
function fill(raw: Raw, statuses: Array<[Status, number]>, from: number): Initiative {
  const r = seeded(raw.slug)
  const known = KNOWN[raw.title] ?? {}
  const scale = SCALE[raw.category] ?? DEFAULT_SCALE
  const root = rootOf(raw.category)
  const status = known.status ?? raw.status ?? r.weighted(statuses)
  const years = r.between(...scale.years)
  // How the real duration compares to the promised one: half are on time.
  const slip = r.next() < 0.5 ? r.between(0.85, 1) : r.between(1.1, 1.9)

  let start = known.startedOn ?? raw.startedOn
  let target = known.targetOn ?? raw.targetOn
  let end = known.endedOn ?? raw.endedOn
  let named = known.firstNamedOn ?? raw.firstNamedOn

  if (status === 'delivered') {
    if (!start && !end && target) start = toIso(toYear(target) - years)
    if (!start && !end) end = toIso(r.between(from + years * slip, NOW - 0.1))
    if (!start) start = toIso(toYear(end!) - years * slip)
    if (!target) target = toIso(toYear(start) + (end ? (toYear(end) - toYear(start)) / slip : years))
    if (!end) end = toIso(Math.min(NOW - 0.05, toYear(start) + (toYear(target) - toYear(start)) * slip))
  } else if (status === 'in_progress') {
    if (!start) start = toIso(target ? toYear(target) - years : r.between(Math.max(from, 2019), NOW - 0.3))
    if (!target) target = toIso(toYear(start) + years)
  } else if (status === 'planned') {
    if (!named) named = toIso(r.between(2022, NOW - 0.2))
    if (!target && r.next() < 0.75) target = toIso(NOW + r.between(1, 6))
  } else if (status === 'announced') {
    if (!named) named = toIso(r.between(2024.5, NOW - 0.05))
  } else {
    // Dropped: most after work had started.
    if (!start && r.next() < 0.6) start = toIso(r.between(Math.max(from, 2008), NOW - 3))
    if (!end) end = toIso(start ? Math.min(NOW - 0.1, toYear(start) + r.between(0.5, 4)) : r.between(2012, NOW - 0.1))
    if (start && !target) target = toIso(toYear(start) + years)
  }
  if (!named) named = toIso(toYear(start ?? end ?? TODAY) - r.between(0.3, 3))

  let planned = known.plannedCost ?? raw.plannedCost
  let actual = known.actualCost ?? raw.actualCost
  if (planned == null && status !== 'announced' && r.next() < 0.85) {
    const [lo, hi] = scale.cost
    planned = Math.round(Math.exp(r.between(Math.log(lo), Math.log(hi))) / 1e5) * 1e5
  }
  if (actual == null && planned != null && start) {
    const done = end ? 1 : Math.min(1, (NOW - toYear(start)) / Math.max(0.5, toYear(target ?? TODAY) - toYear(start)))
    const over = r.next() < 0.6 ? r.between(0.9, 1) : r.between(1.05, 1.5)
    actual = Math.round((planned * (status === 'dropped' ? r.between(0.05, 0.4) : done * over)) / 1e5) * 1e5
  }

  let targets = raw.targets
  const pool = provisionsByRoot.get(root)
  if (targets.length === 0 && pool && r.next() < 0.55) {
    targets = [{ title: r.pick(pool), effect: r.weighted<Effect>([['changes', 60], ['creates', 35], ['ends', 5]]) }]
  }

  return {
    slug: raw.slug,
    title: raw.title,
    tagline: raw.tagline,
    status,
    relevance: known.relevance ?? r.weighted([[1, 3], [2, 4], [3, 4], [4, 3], [5, 2], [6, 1]]),
    category: raw.category,
    root,
    administration: inOffice(named),
    firstNamedOn: named,
    startedOn: start ?? null,
    targetOn: target ?? null,
    endedOn: end ?? null,
    plannedCost: planned ?? null,
    actualCost: actual ?? null,
    targets,
  }
}

const real: Raw[] = snapshot.initiatives.map((i) => ({
  slug: i.slug,
  title: i.title,
  tagline: i.tagline,
  status: i.status as Status | null,
  category: i.category,
  startedOn: i.startedOn,
  targetOn: i.targetOn,
  endedOn: i.endedOn,
  firstNamedOn: i.firstNamedOn,
  plannedCost: i.plannedCost,
  actualCost: i.actualCost,
  targets: (i.targets as Array<{ provision: string; effect: Effect }>).map((t) => ({
    title: provisionTitle.get(t.provision) ?? t.provision,
    effect: t.effect,
  })),
}))

// Milano's with no status are mostly works going on now.
const milano = real.map((raw) =>
  fill(raw, [['in_progress', 38], ['delivered', 30], ['planned', 15], ['dropped', 10], ['announced', 7]], 2008)
)

// ── The large city ───────────────────────────────────────────────────

// Invented efforts in every root Category, to see the section with 500.
const EFFORTS: Record<string, string[]> = {
  'government-and-administration': ['Nuovo sportello digitale', 'Riorganizzazione degli uffici di', 'Nuova sede del Municipio di'],
  finance: ['Vendita degli immobili comunali di', 'Riforma della tariffa di', 'Cessione della quota in'],
  'public-safety-and-justice': ['Nuovo comando di Polizia locale di', 'Videosorveglianza di', 'Nuova caserma dei vigili del fuoco di'],
  'defence-and-foreign-affairs': ['Gemellaggio con', 'Nuovo ufficio di cooperazione per'],
  economy: ['Riqualificazione del mercato comunale di', 'Nuovo distretto del commercio di', 'Bando per le botteghe di'],
  labour: ['Nuovo centro per il lavoro di', 'Programma di formazione per'],
  'transport-and-infrastructure': ['Nuova ciclabile di', 'Riqualificazione di via', 'Nuovo parcheggio di', 'Prolungamento della tranvia a'],
  'energy-and-utilities': ['Teleriscaldamento del quartiere', 'Rinnovo della rete idrica di', 'Fotovoltaico sugli edifici comunali di'],
  environment: ['Nuovo parco di', 'Forestazione di', 'Riapertura del naviglio a', 'Nuova ricicleria di'],
  'housing-and-urban-development': ['Riqualificazione del complesso ERP di via', 'Rigenerazione di', 'Riqualificazione di piazza'],
  health: ['Nuova casa di comunità di', 'Nuovo consultorio di'],
  education: ['Nuova scuola di via', 'Ristrutturazione della scuola di', 'Nuovo asilo nido di'],
  'social-protection': ['Nuovo centro diurno di', 'Nuovo dormitorio di', 'Residenza per anziani di'],
  'culture-sport-and-leisure': ['Nuova biblioteca di', 'Restauro del teatro di', 'Nuovo centro sportivo di', 'Nuova piscina di'],
}
const PLACES = ['Affori', 'Baggio', 'Barona', 'Bicocca', 'Bovisa', 'Chiaravalle', 'Corvetto', 'Crescenzago', 'Dergano', 'Gallaratese', 'Giambellino', 'Gorla', 'Gratosoglio', 'Greco', 'Isola', 'Lambrate', 'Lorenteggio', 'Niguarda', 'Ortica', 'Ponte Lambro', 'Quarto Oggiaro', 'QT8', 'Rogoredo', 'Stadera', 'Turro', 'Vigentino']

const g = seeded('large city')
const generated: Initiative[] = Array.from({ length: 349 }, (_, n) => {
  const root = g.pick(Object.keys(EFFORTS))
  const area = g.pick(categories.filter((c) => c.parent === root)).key
  return fill(
    {
      slug: `generated-${n}`,
      title: `${g.pick(EFFORTS[root])} ${g.pick(PLACES)}`,
      tagline: null,
      status: null,
      category: area,
      startedOn: null,
      targetOn: null,
      endedOn: null,
      firstNamedOn: null,
      plannedCost: null,
      actualCost: null,
      targets: [],
    },
    // A city with its whole history on record: most of it is over.
    [['delivered', 50], ['in_progress', 22], ['planned', 13], ['dropped', 10], ['announced', 5]],
    1998
  )
})

// ── Datasets ─────────────────────────────────────────────────────────

const section = (initiatives: Initiative[]): Section => ({ today: TODAY, administrations, roots, initiatives })

export const datasets = {
  // Milano's 151, every field filled: what the section is designed for.
  Milano: section(milano),
  // 500 across every root Category.
  'Large city': section([...milano, ...generated]),
  // What prod holds today: half with no status, a handful of dates.
  Today: section(
    real.map((raw) => ({
      ...raw,
      relevance: null,
      root: rootOf(raw.category),
      administration: null,
      targets: raw.targets,
    }))
  ),
  Empty: section([]),
}
export type DatasetName = keyof typeof datasets
