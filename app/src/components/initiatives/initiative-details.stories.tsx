import type { Meta, StoryObj } from '@storybook/react'
import { InitiativeFacts, InitiativeTargets } from './initiative-details'

const meta: Meta = {
  title: 'Initiatives/InitiativeDetails',
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  decorators: [
    (Story) => (
      <div className="max-w-xl">
        <Story />
      </div>
    ),
  ],
}

export default meta

export const Facts: StoryObj = {
  render: () => (
    <InitiativeFacts
      facts={['In progress', 'Launched by Giunta Sala II', 'Started 4 Mar 2019', 'Promised for 31 Dec 2027']}
      marks={[]}
    />
  ),
}

export const FactsWithMarks: StoryObj = {
  render: () => (
    <InitiativeFacts
      facts={['In progress', 'Started 12 Jan 2012', 'Promised for 30 Jun 2022']}
      marks={['late', 'over budget']}
    />
  ),
}

// No status known: the line starts with what is known, nothing in its place.
export const FactsWithoutStatus: StoryObj = {
  render: () => <InitiativeFacts facts={['Launched by Giunta Sala II']} marks={[]} />,
}

export const Targets: StoryObj = {
  render: () => (
    <InitiativeTargets
      targets={[
        { id: '1', title: 'Metropolitana M4', href: '/entities/a1b2-comune-di-milano/provisions/c3d4-metropolitana-m4', effect: 'creates' },
        { id: '2', title: 'Linea 73 (bus)', href: '/entities/a1b2-comune-di-milano/provisions/e5f6-linea-73', effect: 'ends' },
        { id: '3', title: 'Servizio ferroviario regionale', href: '/entities/f7a8-regione-lombardia/provisions/b9c0-servizio-ferroviario', effect: 'changes' },
      ]}
    />
  ),
}
