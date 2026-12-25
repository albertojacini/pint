export const idea =
  'The same dense layout as I, with the big projects in a row per policy area instead of on stems: where the big things land, not only when.'

import type { Section } from './data'
import { MilestoneField, OverviewSection, Pair, YearColumns } from './simple'

export function SectionDenseRows({ section }: { section: Section }) {
  return (
    <OverviewSection section={section} dense>
      <Pair>
        <YearColumns section={section} />
        <MilestoneField section={section} by="category" />
      </Pair>
    </OverviewSection>
  )
}
