import type { Meta, StoryObj } from '@storybook/nextjs'
import snapshot from '@/fixtures/comune-di-milano.json'
import { ProvisionsSection, type ProvisionsSectionProps } from './provisions-section'

const meta: Meta<typeof ProvisionsSection> = {
  title: 'Components/Provisions/Provisions section',
  component: ProvisionsSection,
  decorators: [
    (Story) => (
      <main className="container pt-8 pb-16">
        <Story />
      </main>
    ),
  ],
}
export default meta
type Story = StoryObj<typeof ProvisionsSection>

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
function roots(count: (area: string) => number): ProvisionsSectionProps['roots'] {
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

const counts = new Map<string, number>()
for (const p of snapshot.provisions) if (p.category) counts.set(areaOf(p.category), (counts.get(areaOf(p.category)) ?? 0) + 1)
const milano = roots((area) => counts.get(area) ?? 0)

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
    title: 'Provisions',
    total: milano.reduce((n, r) => n + r.total, 0),
    roots: milano,
    lists: [{ key: 'recent', title: 'Recent', items: recent }],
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
  args: { title: 'Provisions', total: 0, roots: roots(() => 0), lists: [] },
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
    title: 'Provisions',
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
