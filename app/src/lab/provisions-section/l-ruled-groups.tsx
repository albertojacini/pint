export const idea =
  'K with full hairlines where they carry meaning: under every line and between two root Categories, top to bottom, so the flow reads as a table whose cells are the roots. Inside a root, only faint dots.'

import type { Section } from './data'
import { InlineGroups } from './inline-groups'

export function SectionRuledGroups({ section }: { section: Section }) {
  return <InlineGroups section={section} ruled />
}
