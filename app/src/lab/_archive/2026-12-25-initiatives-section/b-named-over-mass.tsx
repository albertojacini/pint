export const idea =
  'The most relevant Initiatives as named bars, packed in as few rows as fit, over a quiet shape of how many efforts were open in each year. The mass is felt, the ten are read.'

import type { Section } from './data'
import { Aggregate, Bar, Key, ProjectsSection, Timeline, featured, namedSpan, pack, short, type Scale } from './shared'

/** A row: the title's line, then the bar. */
const ROW = 36

function plot(section: Section, scale: Scale) {
  const span = namedSpan(scale, section.today)
  const named = featured(section)
  const { rows, count } = pack(named, (i) => [span(i)[0], span(i)[1]])
  return {
    height: Math.max(count, 3) * ROW + 12,
    node: (
      <>
        <Aggregate initiatives={section.initiatives} className="text-foreground/[0.07]" />
        {named.map((i) => {
          const top = rows.get(i)! * ROW + 6
          return (
            <div key={i.slug}>
              <span className="pointer-events-none absolute whitespace-nowrap" style={{ left: span(i)[2], top }}>
                {short(i.title)}
              </span>
              <Bar i={i} top={top + 20} />
            </div>
          )
        })}
      </>
    ),
  }
}

export function SectionNamedOverMass({ section }: { section: Section }) {
  return (
    <ProjectsSection section={section}>
      <Timeline section={section} plot={(scale) => plot(section, scale)} />
      <Key section={section} named />
    </ProjectsSection>
  )
}
