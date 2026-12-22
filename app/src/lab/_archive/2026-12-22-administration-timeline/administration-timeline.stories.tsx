import type { Meta, StoryObj } from '@storybook/nextjs'
import { CompareDesktop, ComparePhone, variantStory, type LabVariant } from '../../frame'
import { milan } from './data'
import * as A from './a-lanes-and-digest'

const meta: Meta = { title: 'Archive/2026-12-22 · Administration timeline' }
export default meta
type Story = StoryObj

const variants: LabVariant[] = [
  { id: 'A', name: 'Lanes and digest', idea: A.idea, render: () => <A.AdministrationTimeline {...milan} /> },
]

export const A_LanesAndDigest: Story = { name: 'A · Lanes and digest', ...variantStory(variants, 'A') }

export const Compare_Desktop: Story = {
  name: 'Compare · Desktop',
  render: () => <CompareDesktop variants={variants} />,
}

export const Compare_Phone: Story = {
  name: 'Compare · Phone',
  render: () => <ComparePhone variants={variants} />,
}
