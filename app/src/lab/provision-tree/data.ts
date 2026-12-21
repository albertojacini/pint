// Provision tree: how an Entity's Provisions are laid out once there are a
// hundred of them. The question: Category levels on top (root, then sub-area),
// Provisions and their children beneath, so the top level stays short whatever
// the Entity has.
//
// Milano comes from the snapshot (prod, two roots swept so far, half of the
// Provisions still without icon, status or tagline). The other datasets are
// built from it: empty, huge and odd.
import snapshot from '../fixtures/comune-di-milano.json'
import type { ProvisionIconSpec } from '@/lib/icons/spec'

export type TreeProvision = {
  slug: string
  title: string
  tagline: string | null
  status: string | null
  icon: ProvisionIconSpec | null
  /** The key of its root Category: the color of its icon. */
  root: string | null
  children: TreeProvision[]
}

/** A Category directly under a root, or the root itself for what sits on it. */
export type Area = {
  key: string
  title: string
  /** The Provisions with no parent; children hang under them. */
  provisions: TreeProvision[]
  /** Every Provision in the area, children included. */
  total: number
}

export type Root = { key: string; title: string; description: string | null; areas: Area[]; total: number }

export type Tree = {
  entity: string
  total: number
  /** Every root Category, in the tree's order, those with nothing included. */
  roots: Root[]
  /** Provisions with no Category yet. */
  unplaced: TreeProvision[]
}

type Category = { key: string; parent: string | null; title: string; description: string | null }
type Row = {
  slug: string
  title: string
  tagline: string | null
  status: string | null
  icon: unknown
  category: string | null
  parent: string | null
}

const byTitle = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title, 'it')
const count = (nodes: TreeProvision[]): number => nodes.reduce((n, p) => n + 1 + count(p.children), 0)

export function buildTree(entity: string, categories: Category[], rows: Row[]): Tree {
  const category = new Map(categories.map((c) => [c.key, c]))
  // The root and the sub-area (the Category directly under the root) of a Category.
  const place = (key: string) => {
    const path: Category[] = []
    for (let c = category.get(key); c; c = c.parent ? category.get(c.parent) : undefined) path.unshift(c)
    return { root: path[0], area: path[1] ?? path[0] }
  }
  const slugs = new Set(rows.map((r) => r.slug))
  const node = (r: Row): TreeProvision => ({
    slug: r.slug,
    title: r.title,
    tagline: r.tagline,
    status: r.status,
    icon: (r.icon as ProvisionIconSpec | null) ?? null,
    root: r.category ? place(r.category).root.key : null,
    children: rows.filter((c) => c.parent === r.slug).map(node).sort(byTitle),
  })
  // A child is listed under its parent, whatever its own Category.
  const top = rows.filter((r) => !r.parent || !slugs.has(r.parent))
  const roots = categories
    .filter((c) => c.parent === null)
    .map((root): Root => {
      const areas = [root, ...categories.filter((c) => c.parent === root.key)]
        .map((area): Area => {
          const provisions = top
            .filter((r) => r.category && place(r.category).root.key === root.key && place(r.category).area.key === area.key)
            .map(node)
            .sort(byTitle)
          return { key: area.key, title: area.key === root.key ? 'General' : area.title, provisions, total: count(provisions) }
        })
        .filter((area) => area.total > 0)
      return { key: root.key, title: root.title, description: root.description, areas, total: areas.reduce((n, a) => n + a.total, 0) }
    })
  return { entity, total: rows.length, roots, unplaced: top.filter((r) => !r.category).map(node).sort(byTitle) }
}

const categories = snapshot.categories as Category[]
const rows = snapshot.provisions as Row[]

export const milano = buildTree('Comune di Milano', categories, rows)

// Empty: an Entity nothing has been swept for.
export const empty = buildTree('Comune di Atlantide', categories, [])

// Huge: every root populated (Milano's Provisions copied into each), and one
// sub-area grown to sixty.
const copies = categories
  .filter((c) => c.parent === null)
  .flatMap((root, i) => {
    const areas = categories.filter((c) => c.parent === root.key)
    return rows.slice(0, 24 + ((i * 7) % 30)).map((r, j) => ({
      ...r,
      slug: `${root.key}-${r.slug}`,
      parent: r.parent ? `${root.key}-${r.parent}` : null,
      category: (areas[j % Math.max(areas.length, 1)] ?? root).key,
    }))
  })
const sixty = Array.from({ length: 60 }, (_, i) => ({
  ...rows[i % rows.length],
  slug: `parking-${i}`,
  title: `${rows[i % rows.length].title} ${i + 1}`,
  parent: null,
  category: 'parking',
}))
export const huge = buildTree('Roma Capitale', categories, [...copies, ...sixty])

// Odd: no Category, a Provision on the root itself, three levels of children,
// a very long title, a root with a single Provision.
const odd: Row[] = [
  { slug: 'tpl', title: 'Trasporto pubblico locale', tagline: null, status: 'active', icon: null, category: 'public-transport', parent: null },
  { slug: 'metro', title: 'Metropolitana', tagline: 'Rete di 5 linee', status: 'active', icon: { logo: 'metro' }, category: 'metro', parent: 'tpl' },
  { slug: 'm4', title: 'Linea M4', tagline: null, status: 'active', icon: null, category: 'metro', parent: 'metro' },
  { slug: 'm4-ovest', title: 'Tratta San Cristoforo - Buccinasco', tagline: null, status: 'planned', icon: null, category: 'metro', parent: 'm4' },
  { slug: 'pums', title: 'Mobilità', tagline: 'Sits on the root itself', status: null, icon: null, category: 'transport-and-infrastructure', parent: null },
  {
    slug: 'long',
    title: 'Nullaosta per servizi di linea finalizzati, granturismo e trasporti occasionali di passeggeri su gomma in ambito urbano e metropolitano',
    tagline: 'Un titolo che non sta su una riga, con una descrizione altrettanto lunga che non deve rompere la riga né spingere fuori lo stato',
    status: 'suspended',
    icon: { mark: { glyph: 'Bus' } },
    category: 'public-transport',
    parent: null,
  },
  { slug: 'terme', title: 'Terme comunali', tagline: null, status: 'ended', icon: null, category: 'health', parent: null },
  { slug: 'boh', title: 'Sportello unico', tagline: 'No Category yet', status: null, icon: null, category: null, parent: null },
]
export const oddOnes = buildTree('Comune di Vattelapesca', categories, odd)

export const datasets = { Milano: milano, Empty: empty, Huge: huge, Odd: oddOnes }
export type DatasetName = keyof typeof datasets
