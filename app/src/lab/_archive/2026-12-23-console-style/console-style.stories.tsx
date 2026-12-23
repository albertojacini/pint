import type { Meta, StoryObj } from '@storybook/nextjs'
import { CompareDesktop, ComparePhone, variantStory, type LabVariant } from '../../frame'
import { ConsoleFrame } from './frame'
import * as A from './a-current'
import * as B from './b-plain-console'
import * as C from './c-inline-header'
import * as D from './d-scaled-header'

const meta: Meta = {
  title: 'Archive/2026-12-23 · Console style',
  // The shipped filter bar uses the app router.
  parameters: { nextjs: { appDirectory: true } },
}
export default meta
type Story = StoryObj

const variants: LabVariant[] = [
  { id: 'A', name: 'Current', idea: A.idea, render: () => <A.Current /> },
  { id: 'B', name: 'Plain console', idea: B.idea, render: () => <B.PlainConsole /> },
  { id: 'C', name: 'Inline header', idea: C.idea, render: () => <C.InlineHeader /> },
  { id: 'D', name: 'Scaled header', idea: D.idea, render: () => <D.ScaledHeader /> },
]

export const A_Current: Story = { name: 'A · Current', ...variantStory(variants, 'A', ConsoleFrame) }
export const B_PlainConsole: Story = { name: 'B · Plain console', ...variantStory(variants, 'B', ConsoleFrame) }
export const C_InlineHeader: Story = { name: 'C · Inline header', ...variantStory(variants, 'C', ConsoleFrame) }
export const D_ScaledHeader: Story = { name: 'D · Scaled header', ...variantStory(variants, 'D', ConsoleFrame) }

export const Compare_Desktop: Story = {
  name: 'Compare · Desktop',
  render: () => <CompareDesktop variants={variants} Frame={ConsoleFrame} />,
}

export const Compare_Phone: Story = {
  name: 'Compare · Phone',
  render: () => <ComparePhone variants={variants} Frame={ConsoleFrame} />,
}
