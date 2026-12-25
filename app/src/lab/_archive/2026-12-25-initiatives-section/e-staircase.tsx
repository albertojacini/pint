export const idea =
  'The named bars one to a row, in the order they started, each title set beside its bar: a staircase read top to bottom. The mass of open efforts is a strip of its own underneath.'

import type { Section } from './data'
import { Aggregate, Bar, Key, ProjectsSection, Timeline, barEnd, featured, short, startOf, type Scale } from './shared'

const ROW = 24
/** The strip of open efforts under the bars. */
const STRIP = 44

function plot(section: Section, scale: Scale) {
  const named = featured(section).sort((a, b) => startOf(a)!.localeCompare(startOf(b)!))
  return {
    height: named.length * ROW + STRIP + 12,
    node: (
      <>
        {named.map((i, n) => {
          const start = scale.x(startOf(i)!)
          const label = scale.measure(short(i.title))
          // Before the bar when there is room, after it otherwise.
          const before = start >= label + 10
          return (
            <div key={i.slug}>
              <span
                className="pointer-events-none absolute whitespace-nowrap"
                style={{ top: n * ROW + 3, left: before ? start - label - 10 : barEnd(i, scale, section.today) + 12 }}
              >
                {short(i.title)}
              </span>
              <Bar i={i} top={n * ROW + 8} />
            </div>
          )
        })}
        <div className="absolute inset-x-0 bottom-0" style={{ height: STRIP }}>
          <Aggregate initiatives={section.initiatives} className="text-foreground/[0.12]" />
          <span className="absolute bottom-1 text-[11px] text-muted-foreground" style={{ left: scale.x(section.today) + 8 }}>
            {section.initiatives.filter((i) => startOf(i) && !i.endedOn).length} open
          </span>
        </div>
      </>
    ),
  }
}

export function SectionStaircase({ section }: { section: Section }) {
  return (
    <ProjectsSection section={section}>
      <Timeline section={section} plot={(scale) => plot(section, scale)} />
      <Key section={section} named />
    </ProjectsSection>
  )
}
