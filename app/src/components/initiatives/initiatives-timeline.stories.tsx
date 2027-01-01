import type { Meta, StoryObj } from '@storybook/nextjs'
import snapshot from '@/fixtures/comune-di-milano.json'
import { getDeliveryStanding } from '@/lib/domain/initiative-delivery'
import { InitiativesTimeline, type InitiativesTimelineProps } from './initiatives-timeline'

const meta: Meta<typeof InitiativesTimeline> = {
  title: 'Components/Initiatives/Initiatives timeline',
  component: InitiativesTimeline,
  decorators: [
    (Story) => (
      <main className="container pt-8 pb-16">
        <Story />
      </main>
    ),
  ],
}
export default meta
type Story = StoryObj<typeof InitiativesTimeline>
type Item = InitiativesTimelineProps['items'][number]

const TODAY = '2027-01-01'

type Category = { key: string; parent: string | null; title: string }
const categories = snapshot.categories as Category[]
const roots = categories.filter((c) => c.parent === null)
const rootOf = (key: string) => {
  let c = categories.find((x) => x.key === key)!
  while (c.parent) c = categories.find((x) => x.key === c.parent)!
  return { key: c.key, title: c.title }
}

const terms: InitiativesTimelineProps['terms'] = snapshot.administrations.map((a) => ({
  key: a.termStart,
  // The snapshot has the name only inside the description.
  leader: a.description.match(/(?:led by|term of) (.+)$/)![1],
  start: a.termStart,
  end: a.termEnd,
}))

const steps = new Map<string, string[]>()
for (const c of snapshot.changes) {
  if (c.target.type === 'initiative' && !c.seen) steps.set(c.target.key, [...(steps.get(c.target.key) ?? []), c.date].sort())
}

/** What the snapshot holds: every Initiative with a day. */
const real: Item[] = snapshot.initiatives
  .filter((i) => i.startedOn ?? i.firstNamedOn ?? i.endedOn ?? i.targetOn)
  .map((i) => ({
    key: i.slug,
    title: i.title,
    href: `/entities/comune-di-milano/initiatives/${i.slug}`,
    tagline: i.tagline,
    root: rootOf(i.category),
    relevance: i.relevance,
    standing: getDeliveryStanding(
      { ...i, status: i.status as Parameters<typeof getDeliveryStanding>[0]['status'] },
      TODAY
    ),
    begun: i.status !== 'planned' && i.status !== 'announced',
    firstNamedOn: i.firstNamedOn,
    startedOn: i.startedOn,
    targetOn: i.targetOn,
    endedOn: i.endedOn,
    slip: { firstDeadline: i.targetOn, moves: 0 },
    steps: steps.get(i.slug) ?? [],
  }))

/** Invented: an Entity described in full, `count` Initiatives over `areas` root Categories. Same every build. */
function invented(count: number, areas: number): Item[] {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const iso = (year: number) => {
    const y = Math.floor(year)
    const m = Math.floor((year - y) * 12) + 1
    return `${y}-${String(m).padStart(2, '0')}-15`
  }
  return Array.from({ length: count }, (_, n): Item => {
    const root = roots[Math.floor(random() ** 1.6 * areas)]
    const start = 2006 + random() ** 0.6 * 20.5
    const years = 1 + random() * 6
    const slip = random() < 0.4 ? 1 + random() : 1
    const over = start + years * slip < 2026.9
    const dropped = random() < 0.08
    const status = dropped ? 'dropped' : over ? 'delivered' : 'in_progress'
    const targetOn = iso(start + years)
    const endedOn = dropped ? iso(Math.min(2026.8, start + years * 0.5)) : over ? iso(start + years * slip) : null
    return {
      key: `invented-${n}`,
      title: `Project ${n + 1}`,
      href: '#',
      tagline: 'An invented project, to see the timeline full.',
      root: { key: root.key, title: root.title },
      relevance: 1 + Math.floor(random() ** 2 * 4),
      standing: getDeliveryStanding({ status, targetOn, endedOn, plannedCost: null, actualCost: null }, TODAY),
      begun: true,
      steps: [],
      firstNamedOn: random() < 0.5 ? iso(start - random() * 3) : null,
      startedOn: iso(start),
      targetOn,
      endedOn,
      slip: random() < 0.3 ? { firstDeadline: iso(start + years / 2), moves: 2 } : { firstDeadline: targetOn, moves: 0 },
    }
  }).sort((a, b) => b.relevance! - a.relevance!)
}

/** Milano as it is: hundreds of dots in every policy area. */
export const Snapshot: Story = { args: { today: TODAY, terms, items: real } }

/** A smaller Entity: 60 projects across many policy areas. */
export const Small: Story = { args: { today: TODAY, terms, items: invented(60, 12) } }

/** Few policy areas: two lanes. */
export const TwoAreas: Story = { args: { today: TODAY, terms, items: invented(30, 2) } }

/** No Administration on record: no fields of color. */
export const NoTerms: Story = { args: { today: TODAY, terms: [], items: invented(20, 5) } }

/** Odd ones: started before the line (only its end shows), no Category, due beyond the line, only an end, late before starting, no status. */
export const Odd: Story = {
  args: {
    today: TODAY,
    terms,
    items: [
      { ...invented(1, 1)[0], key: 'early', title: 'Started before the record', startedOn: '1998-03-01', firstNamedOn: null, targetOn: '2004-01-01', endedOn: '2009-06-01', standing: 'delivered' },
      { ...invented(1, 1)[0], key: 'only-end', title: 'Only an end', startedOn: null, firstNamedOn: null, targetOn: null, endedOn: '2014-06-01', standing: 'delivered' },
      { ...invented(1, 1)[0], key: 'late', title: 'Late before starting', relevance: 4, begun: false, startedOn: null, firstNamedOn: '2018-06-01', targetOn: '2024-01-01', endedOn: null, standing: 'overdue' },
      { ...invented(1, 1)[0], key: 'unknown', title: 'Status not known', relevance: 3, startedOn: null, firstNamedOn: '2020-06-01', targetOn: null, endedOn: null, standing: 'unknown' },
      { ...invented(1, 1)[0], key: 'bare', title: 'Only a start date', root: null, relevance: null, startedOn: '2019-05-01', firstNamedOn: null, targetOn: null, endedOn: null, standing: 'under_way' },
      { ...invented(1, 1)[0], key: 'far', title: 'Promised beyond the line', startedOn: '2024-02-01', targetOn: '2040-01-01', endedOn: null, standing: 'under_way' },
    ],
  },
}

/** Nothing to draw: the component renders nothing. */
export const Empty: Story = { args: { today: TODAY, terms, items: [] } }
