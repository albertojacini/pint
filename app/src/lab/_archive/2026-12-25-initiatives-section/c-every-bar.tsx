export const idea =
  'Every Initiative with a start date as a hairline, in a lane for its root Category, none of them named: the whole body of work as a texture, each line answering to the pointer.'

import type { Section } from './data'
import { Bar, Key, ProjectsSection, TINT_TEXT, Timeline, barEnd, pack, startOf, tint, type Scale } from './shared'

/** The height the lanes' rows share out, the line of a lane's name, and the space under a lane. */
const HEIGHT = 380
const NAME = 16
const LANE_GAP = 8

function plot(section: Section, scale: Scale) {
  // A root's Initiatives packed in rows; roots in the tree's order, those with nothing left out.
  const lanes = section.roots
    .map((root) => {
      const items = section.initiatives.filter((i) => i.root === root.key && startOf(i))
      return { root, items, ...pack(items, (i) => [scale.x(startOf(i)!), barEnd(i, scale, section.today)], 6) }
    })
    .filter((lane) => lane.items.length > 0)
  const total = lanes.reduce((n, lane) => n + lane.count, 0)
  // Thinner rows when there are many, never below what the eye can separate.
  const pitch = Math.min(7, Math.max(3, HEIGHT / Math.max(1, total)))
  let top = 0
  const node = lanes.map((lane) => {
    const laneTop = top
    top += NAME + lane.count * pitch + LANE_GAP
    return (
      <div key={lane.root.key}>
        <span className={`pointer-events-none absolute left-1.5 text-[11px] leading-3 ${TINT_TEXT}`} style={{ ...tint(lane.root.key), top: laneTop }}>
          {lane.root.title.charAt(0) + lane.root.title.slice(1).toLowerCase()}
        </span>
        {lane.items.map((i) => (
          <Bar key={i.slug} i={i} plain top={laneTop + NAME + lane.rows.get(i)! * pitch} height={Math.max(2, pitch - 2)} />
        ))}
      </div>
    )
  })
  return { height: top, node }
}

export function SectionEveryBar({ section }: { section: Section }) {
  return (
    <ProjectsSection section={section}>
      <Timeline section={section} plot={(scale) => plot(section, scale)} />
      <Key section={section} />
    </ProjectsSection>
  )
}
