import type { Meta, StoryObj } from '@storybook/react'
import { RecordSources } from './record-sources'
import type { RecordSource } from '@/lib/domain/record-sources'

const meta: Meta<typeof RecordSources> = {
  title: 'Sources/RecordSources',
  component: RecordSources,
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
type Story = StoryObj<typeof RecordSources>

const labels = {
  empty: 'No sources recorded yet',
  untitled: 'Untitled document',
  fetchedOn: 'Fetched',
}

const sources: RecordSource[] = [
  {
    id: '1',
    title: 'Area C - Comune di Milano',
    url: 'https://www.comune.milano.it/aree-tematiche/mobilita/area-c',
    publisher: 'Comune di Milano',
    fetchedOn: '2026-12-14',
  },
  {
    // No title: named by its address
    id: '2',
    title: null,
    url: 'https://www.regione.lombardia.it/wps/portal/istituzionale/HP/DettaglioRedazionale/servizi-e-informazioni/cittadini/mobilita',
    publisher: 'Regione Lombardia',
    fetchedOn: '2026-12-10',
  },
  {
    // A Publisher outside every Entity, auto-named after its host
    id: '3',
    title: 'Area C, cosa cambia dal 2027',
    url: 'https://milano.corriere.it/notizie/area-c-2027',
    publisher: 'milano.corriere.it',
    fetchedOn: '2026-11-30',
  },
  {
    // A Document from before the Inventory: no fetch date, no Publisher
    id: '4',
    title: 'Delibera di Giunta n. 588/2011',
    url: null,
    publisher: null,
    fetchedOn: null,
  },
]

export const WithDocuments: Story = {
  args: { sources, locale: 'en', labels },
}

export const WithoutDocuments: Story = {
  args: { sources: [], locale: 'en', labels },
}

export const Italian: Story = {
  args: {
    sources,
    locale: 'it',
    labels: {
      empty: 'Nessuna fonte registrata',
      untitled: 'Documento senza titolo',
      fetchedOn: 'Consultato il',
    },
  },
}
