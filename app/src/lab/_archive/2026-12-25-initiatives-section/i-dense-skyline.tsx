export const idea =
  'F made dense: the numbers on one line, the two diagrams side by side. The big projects stand on stems, the bigger the taller, with no names until you point at one.'

import type { Section } from './data'
import { MilestoneField, OverviewSection, Pair, YearColumns } from './simple'

export function SectionDenseSkyline({ section }: { section: Section }) {
  return (
    <OverviewSection section={section} dense>
      <Pair>
        <YearColumns section={section} />
        <MilestoneField section={section} by="relevance" />
      </Pair>
    </OverviewSection>
  )
}
