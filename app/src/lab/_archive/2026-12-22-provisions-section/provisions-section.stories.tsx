import type { Meta, StoryObj } from '@storybook/nextjs'
import { CompareDesktop, ComparePhone, variantStory, type LabVariant } from '../../frame'
import { SectionFrame, useSection } from './frame'
import type { Section } from './data'
import * as A from './a-lines'
import * as B from './b-inline'
import * as C from './c-wrapped-lines'
import * as D from './d-console'
import * as E from './e-cells'
import * as K from './k-inline-groups'
import * as L from './l-ruled-groups'
import * as M from './m-light-ruled-groups'

const meta: Meta = { title: 'Archive/2026-12-22 · Provisions section' }
export default meta
type Story = StoryObj

// Each variant reads the dataset the frame's switch is on.
function On({ children }: { children: (section: Section) => React.ReactNode }) {
  return <>{children(useSection())}</>
}

const variants: LabVariant[] = [
  { id: 'A', name: 'Lines', idea: A.idea, render: () => <On>{(s) => <A.SectionLines section={s} />}</On> },
  { id: 'B', name: 'Inline', idea: B.idea, render: () => <On>{(s) => <B.SectionInline section={s} />}</On> },
  { id: 'C', name: 'Wrapped lines', idea: C.idea, render: () => <On>{(s) => <C.SectionWrappedLines section={s} />}</On> },
  // D onward: the inline format (B) in techy visual styles.
  { id: 'D', name: 'Console', idea: D.idea, render: () => <On>{(s) => <D.SectionConsole section={s} />}</On> },
  { id: 'E', name: 'Cells', idea: E.idea, render: () => <On>{(s) => <E.SectionCells section={s} />}</On> },
  // K onward: E iterated, everything inline, a hard separation only between root Categories.
  { id: 'K', name: 'Inline groups', idea: K.idea, render: () => <On>{(s) => <K.SectionInlineGroups section={s} />}</On> },
  { id: 'L', name: 'Ruled groups', idea: L.idea, render: () => <On>{(s) => <L.SectionRuledGroups section={s} />}</On> },
  { id: 'M', name: 'Light ruled groups', idea: M.idea, render: () => <On>{(s) => <M.SectionLightRuledGroups section={s} />}</On> },
]

export const A_Lines: Story = { name: 'A · Lines', ...variantStory(variants, 'A', SectionFrame) }
export const B_Inline: Story = { name: 'B · Inline', ...variantStory(variants, 'B', SectionFrame) }
export const C_WrappedLines: Story = { name: 'C · Wrapped lines', ...variantStory(variants, 'C', SectionFrame) }
export const D_Console: Story = { name: 'D · Console', ...variantStory(variants, 'D', SectionFrame) }
export const E_Cells: Story = { name: 'E · Cells', ...variantStory(variants, 'E', SectionFrame) }
export const K_InlineGroups: Story = { name: 'K · Inline groups', ...variantStory(variants, 'K', SectionFrame) }
export const L_RuledGroups: Story = { name: 'L · Ruled groups', ...variantStory(variants, 'L', SectionFrame) }
export const M_LightRuledGroups: Story = { name: 'M · Light ruled groups', ...variantStory(variants, 'M', SectionFrame) }

export const Compare_Desktop: Story = {
  name: 'Compare · Desktop',
  render: () => <CompareDesktop variants={variants} Frame={SectionFrame} />,
}

export const Compare_Phone: Story = {
  name: 'Compare · Phone',
  render: () => <ComparePhone variants={variants} Frame={SectionFrame} />,
}
