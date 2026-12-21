export const idea =
  'E as one flowing line: every root Category and its sub-areas run inline, a hard rule only where one root ends and the next begins, a faint dot between sub-areas, root names in sentence case.'

import type { Section } from './data'
import { InlineGroups } from './inline-groups'

export function SectionInlineGroups({ section }: { section: Section }) {
  return <InlineGroups section={section} />
}
