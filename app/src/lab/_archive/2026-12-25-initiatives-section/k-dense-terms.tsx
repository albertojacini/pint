export const idea =
  'The dense layout of I, with the big projects in a row per mayor, every row one term wide, and a row on top for what is still owed. Dot size is relevance.'

import type { Section } from './data'
import { MilestoneTerms, OverviewSection, Pair, YearColumns } from './simple'

export function SectionDenseTerms({ section }: { section: Section }) {
  return (
    <OverviewSection section={section} dense>
      <Pair>
        <YearColumns section={section} />
        <MilestoneTerms section={section} />
      </Pair>
    </OverviewSection>
  )
}
