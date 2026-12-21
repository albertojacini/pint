export const idea =
  'The inline section as a dark data console: one monospace face, a bordered panel with header strips like a table\'s column heads, hairlines for structure, and the root Category colors as the only color.'

import type { Section } from './data'
import { Console, dark } from './techy'

export function SectionConsole({ section }: { section: Section }) {
  return <Console section={section} theme={dark} />
}
