export const idea =
  'The named bars of B, each in the lane of its root Category. Behind every lane, in its color, how many efforts of that Category were open: where the work went, and when.'

import type { Section } from './data'
import { Aggregate, Bar, Key, ProjectsSection, TINT_TEXT, Timeline, featured, namedSpan, pack, short, startOf, tint, type Scale } from './shared'

const ROW = 36
/** A lane with no named bar is this tall: room for its name and its shape. */
const BARE = 22
const LANE_GAP = 6

function plot(section: Section, scale: Scale) {
  const span = namedSpan(scale, section.today)
  const named = featured(section)
  const lanes = section.roots
    .map((root) => ({
      root,
      all: section.initiatives.filter((i) => i.root === root.key && startOf(i)),
      named: named.filter((i) => i.root === root.key),
    }))
    .filter((lane) => lane.all.length > 0)
  let top = 0
  const node = lanes.map((lane) => {
    const { rows, count } = pack(lane.named, (i) => [span(i)[0], span(i)[1]])
    const height = count ? count * ROW + 6 : BARE
    const laneTop = top
    top += height + LANE_GAP
    return (
      <div key={lane.root.key} className="absolute inset-x-0" style={{ ...tint(lane.root.key), top: laneTop, height }}>
        <Aggregate initiatives={lane.all} className={`opacity-[0.16] ${TINT_TEXT}`} />
        <span className={`pointer-events-none absolute left-1.5 top-0.5 text-[11px] leading-3 ${TINT_TEXT}`}>
          {lane.root.title.charAt(0) + lane.root.title.slice(1).toLowerCase()}
        </span>
        {lane.named.map((i) => {
          const y = rows.get(i)! * ROW + 4
          return (
            <div key={i.slug}>
              <span className="pointer-events-none absolute whitespace-nowrap" style={{ left: span(i)[2], top: y }}>
                {short(i.title)}
              </span>
              <Bar i={i} top={y + 20} />
            </div>
          )
        })}
      </div>
    )
  })
  return { height: top, node }
}

export function SectionCategoryLanes({ section }: { section: Section }) {
  return (
    <ProjectsSection section={section}>
      <Timeline section={section} plot={(scale) => plot(section, scale)} />
      <Key section={section} named />
    </ProjectsSection>
  )
}
