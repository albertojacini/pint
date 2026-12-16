import type { Meta, StoryObj } from '@storybook/nextjs'
import { CompareDesktop, ComparePhone, LabFrame, type LabVariant } from '../frame'
import { milanCasa } from './data'
import { TopicFrontPage } from './a-front-page'
import { TopicImpactMap } from './b-impact-map'
import { TopicCards } from './c-cards'
import { TopicMasonry } from './d-masonry'

const meta: Meta = { title: 'Lab/Topic overview' }
export default meta
type Story = StoryObj

const variants: LabVariant[] = [
  { id: 'A', name: 'Front page', render: () => <TopicFrontPage {...milanCasa} /> },
  {
    id: 'B',
    name: 'Impact map',
    render: () => (
      <div className="max-w-2xl">
        <TopicImpactMap {...milanCasa} />
      </div>
    ),
  },
  { id: 'C', name: 'Cards', render: () => <TopicCards {...milanCasa} /> },
  { id: 'D', name: 'Masonry', render: () => <TopicMasonry {...milanCasa} /> },
]

function single(id: string) {
  return function Single() {
    return <LabFrame>{variants.find((v) => v.id === id)!.render()}</LabFrame>
  }
}

export const A_FrontPage: Story = {
  name: 'A · Front page',
  parameters: {
    docs: {
      description: {
        story:
          "Problem → response: the topic's state in one line, then measures in three tense slots (in vigore, in arrivo, concluse), each led by its highest-impact measure.",
      },
    },
  },
  render: single('A'),
}

export const B_ImpactMap: Story = {
  name: 'B · Impact map',
  parameters: {
    docs: {
      description: {
        story: 'Every measure placed on a map by depth (x) and reach (y), bubble size = money involved, style = tense.',
      },
    },
  },
  render: single('B'),
}

export const C_Cards: Story = {
  name: 'C · Cards',
  parameters: {
    docs: {
      description: {
        story: 'One sequence of uniform cards ranked by relevance, tinted on a single-hue ramp so colour never reads as a verdict.',
      },
    },
  },
  render: single('C'),
}

export const D_Masonry: Story = {
  name: 'D · Masonry',
  parameters: {
    docs: {
      description: {
        story:
          'The cards of C as free-height masonry tiles with an impact score (1–10), higher tiers get more room; tried in several palettes.',
      },
    },
  },
  render: single('D'),
}

export const Compare_Desktop: Story = {
  name: 'Compare · Desktop',
  render: () => <CompareDesktop variants={variants} />,
}

export const Compare_Phone: Story = {
  name: 'Compare · Phone',
  render: () => <ComparePhone variants={variants} />,
}
