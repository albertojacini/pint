import type { Meta, StoryObj } from '@storybook/nextjs'
import { CompareDesktop, ComparePhone, variantStory, type LabVariant } from '../../frame'
import { milanCasa } from './data'
import * as A from './a-front-page'
import * as B from './b-impact-map'
import * as C from './c-cards'
import * as D from './d-masonry'

const meta: Meta = { title: 'Archive/2026-12-22 · Topic overview' }
export default meta
type Story = StoryObj

const variants: LabVariant[] = [
  { id: 'A', name: 'Front page', idea: A.idea, render: () => <A.TopicFrontPage {...milanCasa} /> },
  {
    id: 'B',
    name: 'Impact map',
    idea: B.idea,
    render: () => (
      <div className="max-w-2xl">
        <B.TopicImpactMap {...milanCasa} />
      </div>
    ),
  },
  { id: 'C', name: 'Cards', idea: C.idea, render: () => <C.TopicCards {...milanCasa} /> },
  { id: 'D', name: 'Masonry', idea: D.idea, render: () => <D.TopicMasonry {...milanCasa} /> },
]

export const A_FrontPage: Story = { name: 'A · Front page', ...variantStory(variants, 'A') }
export const B_ImpactMap: Story = { name: 'B · Impact map', ...variantStory(variants, 'B') }
export const C_Cards: Story = { name: 'C · Cards', ...variantStory(variants, 'C') }
export const D_Masonry: Story = { name: 'D · Masonry', ...variantStory(variants, 'D') }

export const Compare_Desktop: Story = {
  name: 'Compare · Desktop',
  render: () => <CompareDesktop variants={variants} />,
}

export const Compare_Phone: Story = {
  name: 'Compare · Phone',
  render: () => <ComparePhone variants={variants} />,
}
