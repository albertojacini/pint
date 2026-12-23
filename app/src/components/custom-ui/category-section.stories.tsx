import type { Meta, StoryObj } from '@storybook/nextjs'
import snapshot from '@/fixtures/comune-di-milano.json'
import { CategorySection, type CategorySectionProps } from './category-section'

const meta: Meta<typeof CategorySection> = {
  title: 'Components/Custom UI/Category section',
  component: CategorySection,
  decorators: [
    (Story) => (
      <main className="container pt-8 pb-16">
        <Story />
      </main>
    ),
  ],
}
export default meta
type Story = StoryObj<typeof CategorySection>

type Category = { key: string; parent: string | null; title: string }
const categories = snapshot.categories as Category[]
const href = (key: string) => `/entities/comune-di-milano/provisions?category=${key}`

/** The sub-area (the Category directly under a root) of a Category. */
const areaOf = (key: string) => {
  const path: Category[] = []
  for (let c = categories.find((x) => x.key === key); c; c = categories.find((x) => x.key === c!.parent)) path.unshift(c)
  return path[1]?.key ?? path[0].key
}
const rootOf = (key: string) => {
  let c = categories.find((x) => x.key === key)!
  while (c.parent) c = categories.find((x) => x.key === c.parent)!
  return c.key
}

/** Every root, its sub-areas with anything in them, biggest first: as the loader builds them. */
function roots(count: (area: string) => number): CategorySectionProps['roots'] {
  return categories
    .filter((c) => c.parent === null)
    .map((root) => {
      const areas = categories
        .filter((c) => c.parent === root.key)
        .map((a) => ({ key: a.key, title: a.title, count: count(a.key), href: href(a.key) }))
        .filter((a) => a.count > 0)
        .sort((a, b) => b.count - a.count)
      return { key: root.key, title: root.title, total: areas.reduce((n, a) => n + a.count, 0), href: href(root.key), areas }
    })
}

const countsOf = (records: Array<{ category: string | null }>) => {
  const counts = new Map<string, number>()
  for (const r of records) if (r.category) counts.set(areaOf(r.category), (counts.get(areaOf(r.category)) ?? 0) + 1)
  return roots((area) => counts.get(area) ?? 0)
}
const milano = countsOf(snapshot.provisions)

const recent = snapshot.provisions
  .filter((p) => p.startsOn && p.category)
  .sort((a, b) => b.startsOn!.localeCompare(a.startsOn!))
  .slice(0, 6)
  .map((p) => ({
    key: p.slug,
    title: p.title,
    href: `/entities/comune-di-milano/provisions/${p.slug}`,
    root: rootOf(p.category!),
    value: p.startsOn!.slice(0, 4),
    hint: p.startsOn!,
  }))

/** Milano as the snapshot holds it: real counts, the most recently started Provisions. */
export const Milano: Story = {
  args: {
    title: 'Services',
    total: milano.reduce((n, r) => n + r.total, 0),
    roots: milano,
    lists: [{ key: 'recent', title: 'Recent', items: recent }],
  },
}

const milanoInitiatives = countsOf(snapshot.initiatives)
const initiativeList = (slugs: Array<[slug: string, value?: string]>) =>
  slugs.map(([slug, value]) => {
    const i = snapshot.initiatives.find((x) => x.slug === slug)!
    return { key: slug, title: i.title, href: '#', root: i.category && rootOf(i.category), value }
  })
const withStatus = (status: string) =>
  snapshot.initiatives.filter((i) => i.status === status && !i.targetOn && !i.endedOn).map((i): [string] => [i.slug])

/** Milano's Initiatives: real counts and names, the values beside the finished ones invented. */
export const Initiatives: Story = {
  args: {
    title: 'Projects',
    total: milanoInitiatives.reduce((n, r) => n + r.total, 0),
    action: <a href="#" className="text-sm text-link">View all</a>,
    roots: milanoInitiatives,
    lists: [
      { key: 'under_way', title: 'In progress', items: initiativeList(withStatus('in_progress').slice(0, 6)) },
      {
        key: 'ended',
        title: 'Finished',
        items: initiativeList([
          ...withStatus('delivered').slice(0, 2).map(([slug]): [string, string] => [slug, '2y']),
          ...withStatus('dropped').slice(0, 1).map(([slug]): [string, string] => [slug, 'dropped · 3y']),
        ]),
      },
    ],
  },
}

export const Dark: Story = {
  args: Milano.args,
  decorators: [
    (Story) => (
      <div className="dark">
        <div className="min-h-screen bg-background text-foreground">
          <Story />
        </div>
      </div>
    ),
  ],
}

/** Nothing swept yet: every root greyed out, no lists. */
export const Empty: Story = {
  args: { title: 'Services', total: 0, roots: roots(() => 0), lists: [] },
}

// Four-digit counts, a root with a single sub-area, a very long title, a list of one.
const odd = roots((area) => {
  const root = rootOf(area)
  if (root === 'transport-and-infrastructure') return 1200 + area.length * 37
  if (root === 'housing-and-urban-development') return area === categories.find((c) => c.parent === root)!.key ? 1 : 0
  return area.length % 9
})

export const Odd: Story = {
  args: {
    title: 'Services',
    total: odd.reduce((n, r) => n + r.total, 0),
    roots: odd,
    lists: [
      {
        key: 'relevant',
        title: 'Most relevant',
        items: [
          {
            key: 'long',
            title: 'Nullaosta per servizi di linea finalizzati, granturismo e trasporti occasionali',
            href: '#',
            root: 'transport-and-infrastructure',
            value: '1,204,318',
            hint: 'Passengers a year',
          },
          ...recent.slice(0, 3),
        ],
      },
      { key: 'recent', title: 'Recent', items: recent.slice(0, 1) },
    ],
  },
}
