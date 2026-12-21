export const idea =
  'L on a light page: the same flow, hairlines under every line and between root Categories, white panel on a pale grey ground, the root colors at full strength.'

import type { Section } from './data'
import { InlineGroups } from './inline-groups'
import { light } from './techy'

export function SectionLightRuledGroups({ section }: { section: Section }) {
  return <InlineGroups section={section} ruled theme={light} />
}
