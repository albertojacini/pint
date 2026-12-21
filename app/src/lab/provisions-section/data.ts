// Provisions section: how dense the Provisions section of an Entity's overview
// can be. A Category block on top (root Categories, their sub-areas, counts),
// then short lists ("Most relevant", "Recent", tag-based ones), every item
// carrying one bare number.
//
// The Categories come from the snapshot. Almost everything else is INVENTED,
// because the product does not hold it yet: the counts of the twelve roots
// not swept, every list (relevance, tags) and every number beside an item
// (riders, fees, days). They are there to judge the look, not to be believed.
import snapshot from '../fixtures/comune-di-milano.json'

export type Area = { key: string; title: string; count: number }
export type Root = { key: string; title: string; total: number; areas: Area[] }

export type Item = {
  title: string
  /** The key of its root Category: its color. */
  root: string
  /** The bare number, already compact: "1.4m", "7.50", "12d". */
  value: string
  /** What the number measures: shown on hover only. */
  hint: string
}
export type List = { key: string; title: string; items: Item[]; more: number }

export type Section = { entity: string; total: number; roots: Root[]; lists: List[] }

type Category = { key: string; parent: string | null; title: string }
const categories = snapshot.categories as Category[]
const rootCategories = categories.filter((c) => c.parent === null)

/** The sub-area (the Category directly under a root) of a Category. */
const areaOf = (key: string) => {
  const path: Category[] = []
  for (let c = categories.find((x) => x.key === key); c; c = categories.find((x) => x.key === c!.parent)) path.unshift(c)
  return path[1]?.key ?? path[0].key
}
const real = new Map<string, number>()
for (const p of snapshot.provisions) {
  if (!p.category) continue
  const area = areaOf(p.category)
  real.set(area, (real.get(area) ?? 0) + 1)
}

/** Sub-areas with nothing are left out; the biggest come first. */
function roots(count: (area: Category, rootIndex: number, areaIndex: number) => number): Root[] {
  return rootCategories.map((root, i) => {
    const areas = categories
      .filter((c) => c.parent === root.key)
      .map((area, j) => ({ key: area.key, title: area.title, count: count(area, i, j) }))
      .filter((a) => a.count > 0)
      .sort((a, b) => b.count - a.count)
    return { key: root.key, title: root.title, total: areas.reduce((n, a) => n + a.count, 0), areas }
  })
}
const sum = (rs: Root[]) => rs.reduce((n, r) => n + r.total, 0)

const T = 'transport-and-infrastructure'
const H = 'housing-and-urban-development'

// Invented lists. The titles are Milano's where it has the Provision.
const relevant: Item[] = [
  { title: 'Metropolitana', root: T, value: '1.4m', hint: 'Riders a day' },
  { title: 'Area C', root: T, value: '7.50', hint: 'Daily charge, €' },
  { title: 'Case popolari', root: H, value: '28k', hint: 'Dwellings' },
  { title: 'TARI', root: 'finance', value: '331', hint: 'Average bill a year, €' },
  { title: 'Asili nido', root: 'education', value: '9.8k', hint: 'Places' },
  { title: 'Piano di governo del territorio', root: H, value: '2030', hint: 'Horizon' },
]
const recent: Item[] = [
  { title: 'Linea M4', root: T, value: '12d', hint: 'Last change 12 days ago' },
  { title: 'Salva affitto', root: H, value: '3w', hint: 'Started 3 weeks ago' },
  { title: 'Zone 30', root: T, value: '5w', hint: 'Extended 5 weeks ago' },
  { title: 'Piano aria e clima', root: 'environment', value: '2mo', hint: 'Updated 2 months ago' },
  { title: 'Imposta di soggiorno', root: 'finance', value: '2mo', hint: 'Rate changed 2 months ago' },
  { title: 'Bike sharing a postazioni fisse', root: T, value: '3mo', hint: 'New contract 3 months ago' },
]
const drivers: Item[] = [
  { title: 'Area B', root: T, value: '128', hint: 'Area covered, km²' },
  { title: 'Area C', root: T, value: '7.50', hint: 'Daily charge, €' },
  { title: 'Sosta a pagamento', root: T, value: '2.00', hint: 'An hour in the centre, €' },
  { title: 'Parcheggi residenziali', root: T, value: '94k', hint: 'Permits' },
  { title: 'Controllo delle infrazioni stradali', root: T, value: '2.9m', hint: 'Fines a year' },
  { title: 'Zone 30', root: T, value: '310', hint: 'Streets, km' },
]
const money: Item[] = [
  { title: 'TARI', root: 'finance', value: '331', hint: 'Average bill a year, €' },
  { title: 'IMU', root: 'finance', value: '1.14', hint: 'Rate, %' },
  { title: 'Addizionale IRPEF', root: 'finance', value: '0.8', hint: 'Rate, %' },
  { title: 'Imposta di soggiorno', root: 'finance', value: '5', hint: 'A night, up to, €' },
  { title: 'Abbonamento ATM', root: T, value: '39', hint: 'A month, €' },
  { title: 'Refezione scolastica', root: 'education', value: '4.20', hint: 'A meal, up to, €' },
]
const lists = (more: number[]): List[] => [
  { key: 'relevant', title: 'Most relevant', items: relevant, more: more[0] },
  { key: 'recent', title: 'Recent', items: recent, more: more[1] },
  { key: 'drivers', title: 'Affects drivers', items: drivers, more: more[2] },
  { key: 'money', title: 'Costs you money', items: money, more: more[3] },
]

// Full: the state the section is designed for, every root swept. Milano's two
// roots keep their real counts, the other twelve are invented.
const fullRoots = roots((area, i, j) => real.get(area.key) ?? ((i * 7 + j * 13) % 17) + 1)
export const full: Section = { entity: 'Comune di Milano', total: sum(fullRoots), roots: fullRoots, lists: lists([577, 41, 23, 17]) }

// Today: what prod holds, two roots swept. Only the counts are real.
const todayRoots = roots((area) => real.get(area.key) ?? 0)
const swept = (items: Item[]) => items.filter((i) => i.root === T || i.root === H)
export const today: Section = {
  entity: 'Comune di Milano',
  total: sum(todayRoots),
  roots: todayRoots,
  lists: lists([102, 9, 23, 0]).map((l) => ({ ...l, items: swept(l.items) })),
}

// Odd: four-digit counts, a root with one sub-area, long titles and numbers,
// a list of one and a list of none.
const oddRoots = roots((area, i, j) => (i === 2 ? (j === 0 ? 1 : 0) : i === 0 ? 1200 + j * 317 : ((i * 5 + j * 11) % 9) + 1))
export const odd: Section = {
  entity: 'Città metropolitana di Reggio di Calabria',
  total: sum(oddRoots),
  roots: oddRoots,
  lists: [
    {
      key: 'relevant',
      title: 'Most relevant',
      more: 12048,
      items: [
        { title: 'Nullaosta per servizi di linea finalizzati, granturismo e trasporti occasionali', root: T, value: '1,204,318', hint: 'Passengers a year' },
        ...relevant.slice(0, 4),
      ],
    },
    { key: 'recent', title: 'Recent', items: recent.slice(0, 1), more: 0 },
    { key: 'drivers', title: 'Affects drivers', items: [], more: 0 },
    { key: 'money', title: 'Costs you money', items: money, more: 3 },
  ],
}

export const datasets = { Full: full, Today: today, Odd: odd }
export type DatasetName = keyof typeof datasets
