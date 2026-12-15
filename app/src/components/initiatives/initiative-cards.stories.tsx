import type { Meta, StoryObj } from '@storybook/react'
import { InitiativeCardExtraSmall, InitiativeRow } from './initiative-cards'

const meta: Meta = {
  title: 'Initiatives/InitiativeCards',
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
  },
}

export default meta

const labels = { late: 'late', overBudget: 'over budget' }

export const ExtraSmall: StoryObj = {
  render: () => (
    <div className="max-w-sm">
      <InitiativeCardExtraSmall
        labels={labels}
        initiative={{ title: 'Nuovo Stadio San Siro', status: 'planned', statusLabel: 'Planned' }}
      />
      <InitiativeCardExtraSmall
        labels={labels}
        initiative={{
          title: 'Prolungamento M1 Monza-Bettola',
          status: 'in_progress',
          statusLabel: 'In progress',
        }}
      />
      <InitiativeCardExtraSmall
        labels={labels}
        initiative={{
          title: 'Metro M4',
          status: 'in_progress',
          statusLabel: 'In progress',
          late: true,
          overBudget: true,
        }}
      />
      <InitiativeCardExtraSmall
        labels={labels}
        initiative={{
          title: 'MIND Milano Innovation District - Fase 1',
          status: 'delivered',
          statusLabel: 'Delivered',
        }}
      />
      <InitiativeCardExtraSmall
        labels={labels}
        initiative={{ title: 'Riapertura dei Navigli', status: 'dropped', statusLabel: 'Dropped' }}
      />
      <InitiativeCardExtraSmall
        labels={labels}
        initiative={{
          title: 'Copertura della Circonvallazione',
          status: 'announced',
          statusLabel: 'Announced',
        }}
      />
      <InitiativeCardExtraSmall
        labels={labels}
        // No Document read states its status: nothing is shown in its place
        initiative={{ title: 'Nuova linea tranviaria Niguarda', status: null, statusLabel: null }}
      />
    </div>
  ),
}

export const Rows: StoryObj = {
  render: () => (
    <div className="max-w-xl divide-y">
      <InitiativeRow
        labels={labels}
        initiative={{
          title: 'Prolungamento M1 Monza-Bettola',
          tagline: "Progettazione e realizzazione dell'estensione della M1 verso Monza",
          status: 'in_progress',
          statusLabel: 'In progress',
          effectLabel: 'Changes this provision',
          entityName: 'Comune di Milano',
          targetLabel: 'Promised for 31 Dec 2029',
        }}
      />
      <InitiativeRow
        labels={labels}
        initiative={{
          title: 'Cofinanziamento prolungamento M1',
          tagline: "Quota regionale per l'estensione della M1 verso Monza",
          status: 'in_progress',
          statusLabel: 'In progress',
          effectLabel: 'Changes this provision',
          entityName: 'Regione Lombardia',
          targetLabel: 'Promised for 31 Dec 2025',
          late: true,
        }}
      />
      <InitiativeRow
        labels={labels}
        // No known status
        initiative={{
          title: 'Riqualificazione di Piazzale Loreto',
          tagline: 'Nuova piazza pedonale al posto della rotatoria',
          status: null,
          statusLabel: null,
          effectLabel: 'Changes this provision',
          entityName: 'Comune di Milano',
        }}
      />
    </div>
  ),
}
