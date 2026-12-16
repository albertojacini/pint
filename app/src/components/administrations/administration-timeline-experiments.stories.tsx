import type { Meta, StoryObj } from '@storybook/react'
import { AdministrationTimeline, type AdministrationTimelineProps } from './administration-timeline'

const meta = {
  title: 'Administrations/AdministrationTimelineExperiments',
  component: AdministrationTimeline,
  parameters: {
    layout: 'padded',
  },
  decorators: [
    (Story) => (
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground max-w-3xl">
          Prototype. Milan data is illustrative: partly from the Dec 2026 deep-research run (PGT 2030 quota, Piano
          Casa, ERP recovery, morosità incolpevole, food hubs, 2025 investigation, OCA rents), partly from general
          knowledge, with approximate days. Not verified for production.
        </p>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AdministrationTimeline>

export default meta
type Story = StoryObj<typeof meta>

// ============================================================================
// Milan sample data
// ============================================================================

const milan: AdministrationTimelineProps = {
  now: '2026-12-06',
  administrations: [
    { id: 'pisapia', name: 'Giunta Pisapia', mayor: 'Giuliano Pisapia', termStart: '2011-06-01', termEnd: '2016-06-21' },
    { id: 'sala-1', name: 'Giunta Sala I', mayor: 'Giuseppe Sala', termStart: '2016-06-21', termEnd: '2021-10-18' },
    { id: 'sala-2', name: 'Giunta Sala II', mayor: 'Giuseppe Sala', termStart: '2021-10-18', termEnd: '2027-06-30' },
  ],
  elections: [
    { date: '2011-05-30', label: 'Elezioni comunali 2011' },
    { date: '2016-06-19', label: 'Elezioni comunali 2016' },
    { date: '2021-10-04', label: 'Elezioni comunali 2021' },
    { date: '2027-05-30', label: 'Elezioni comunali 2027 (data da definire)', planned: true },
  ],
  members: [
    { id: 'maran-in', date: '2016-06-23', person: 'Pierfrancesco Maran', role: 'Assessore Urbanistica', kind: 'in', relevance: 6 },
    { id: 'maran-out', date: '2021-10-18', person: 'Pierfrancesco Maran', role: 'Assessore Urbanistica', kind: 'out', relevance: 5 },
    { id: 'tancredi-in', date: '2021-11-01', person: 'Giancarlo Tancredi', role: 'Assessore Rigenerazione urbana', kind: 'in', relevance: 6 },
    { id: 'tancredi-out', date: '2025-07-21', person: 'Giancarlo Tancredi', role: 'Assessore Rigenerazione urbana (dimissioni)', kind: 'out', relevance: 9 },
  ],
  themes: [
    { id: 'casa', label: 'Casa', color: 'orange' },
    { id: 'welfare', label: 'Welfare e costo della vita', color: 'teal' },
    { id: 'mobilita', label: 'Mobilità', color: 'blue' },
  ],
  provisions: [
    {
      id: 'ers-quota',
      title: 'Quota obbligatoria ERS',
      theme: 'casa',
      startsOn: '2012-11-21',
      endsOn: null,
      relevance: 9,
      segments: [
        { from: '2012-11-21', label: '35%', intensity: 0.55 },
        { from: '2020-02-05', label: '40%', intensity: 0.8 },
      ],
      changes: [
        { id: 'pgt2012', date: '2012-11-21', type: 'actual', label: 'PGT 2012 in vigore: 35% ERS sopra 10.000 mq', relevance: 8 },
        { id: 'pgt2030-ok', date: '2019-10-14', type: 'actual', label: 'Consiglio approva PGT 2030 (26-12)', relevance: 8 },
        { id: 'pgt2030-in', date: '2020-02-05', type: 'actual', label: 'PGT 2030 in vigore: quota ERS al 40%', relevance: 9 },
        { id: 'revision', date: '2023-03-15', type: 'actual', label: 'Tancredi annuncia revisione: quota anche sotto 10.000 mq', relevance: 6 },
        { id: 'pirellino', date: '2023-12-15', type: 'actual', label: 'Consiglio di Stato: Pirellino esentato dal 40%', relevance: 6 },
        { id: 'revision-adopt', date: '2027-03-01', type: 'planned', label: 'Revisione PGT (stato incerto)', relevance: 5 },
      ],
    },
    {
      id: 'premialita',
      title: 'Premialità volumetrica housing sociale',
      theme: 'casa',
      startsOn: '2020-02-05',
      endsOn: null,
      relevance: 6,
      changes: [],
    },
    {
      id: 'piano-casa',
      title: 'Piano Casa accessibile',
      theme: 'casa',
      startsOn: '2024-10-24',
      endsOn: '2034-12-31',
      relevance: 9,
      changes: [
        { id: 'pc-delibera', date: '2024-10-24', type: 'actual', label: 'Delibera di Giunta 1299/2024: 10.000 alloggi a ≤80 €/mq', relevance: 9 },
        { id: 'pc-bandi', date: '2025-05-28', type: 'actual', label: 'Chiusura prime manifestazioni di interesse', relevance: 5 },
        { id: 'pc-target', date: '2034-12-31', type: 'planned', label: 'Obiettivo: 10.000 alloggi (6.500 a Milano)', relevance: 7 },
      ],
    },
    {
      id: 'erp-sfitti',
      title: 'Recupero alloggi ERP sfitti',
      theme: 'casa',
      startsOn: '2025-07-15',
      endsOn: '2027-12-31',
      relevance: 7,
      changes: [
        { id: 'erp-budget', date: '2025-07-15', type: 'actual', label: 'Variazione di bilancio: 21M€ + 50M€', relevance: 7 },
        { id: 'erp-800', date: '2026-12-31', type: 'planned', label: 'Obiettivo: 800 alloggi recuperati nel 2026', relevance: 6 },
        { id: 'erp-2500', date: '2027-12-31', type: 'planned', label: 'Obiettivo: 2.500 alloggi nel 2025-2027', relevance: 6 },
      ],
    },
    {
      id: 'morosita',
      title: 'Contributi morosità incolpevole',
      theme: 'casa',
      startsOn: '2014-06-01',
      endsOn: null,
      relevance: 5,
      changes: [
        { id: 'mor-reg', date: '2025-11-15', type: 'actual', label: 'Regione: 2,5M€ per ~2.400 famiglie lombarde', relevance: 4 },
        { id: 'mor-2026', date: '2026-01-14', type: 'actual', label: 'Aperto bando 2026 (fino al 31 dic)', relevance: 5 },
      ],
    },
    {
      id: 'food-hubs',
      title: 'Hub di quartiere contro lo spreco',
      theme: 'welfare',
      startsOn: '2019-01-01',
      endsOn: null,
      relevance: 6,
      segments: [
        { from: '2019-01-01', label: '1-2 hub', intensity: 0.3 },
        { from: '2022-01-01', label: '4 hub', intensity: 0.5 },
        { from: '2025-01-01', label: '8 hub', intensity: 0.85 },
      ],
      changes: [
        { id: 'fh-2021', date: '2021-12-31', type: 'actual', label: '170 t recuperate (Isola, Lambrate)', relevance: 4 },
        { id: 'fh-2024', date: '2024-12-31', type: 'actual', label: '795 t recuperate (~15.000 famiglie)', relevance: 5 },
        { id: 'fh-2025', date: '2025-12-31', type: 'actual', label: '1.057 t recuperate, 8 hub (~18.000 famiglie)', relevance: 6 },
      ],
    },
    {
      id: 'pedaggi',
      title: 'Pedaggi urbani',
      theme: 'mobilita',
      startsOn: '2008-01-02',
      endsOn: null,
      relevance: 9,
      segments: [
        { from: '2008-01-02', label: 'Ecopass', intensity: 0.4 },
        { from: '2012-01-16', label: 'Area C €5', intensity: 0.6 },
        { from: '2024-10-01', label: '€7,50', intensity: 0.85 },
      ],
      changes: [
        { id: 'areac', date: '2012-01-16', type: 'actual', label: 'Ecopass sostituito da Area C (€5)', relevance: 9 },
        { id: 'areab', date: '2019-02-25', type: 'actual', label: 'Attivata Area B (LEZ)', relevance: 8 },
        { id: 'areac-750', date: '2024-10-01', type: 'actual', label: 'Area C: tariffa a €7,50', relevance: 7 },
      ],
    },
  ],
  events: [
    { id: 'expo', date: '2015-05-01', type: 'milestone', title: 'Apertura Expo Milano 2015', relevance: 8 },
    { id: 'pgt-vote', date: '2019-10-14', type: 'resolution', title: 'Approvazione PGT Milano 2030', relevance: 8 },
    { id: 'cds', date: '2023-12-15', type: 'ruling', title: 'Consiglio di Stato sul Pirellino (Coima)', relevance: 6 },
    { id: 'pc-del', date: '2024-10-24', type: 'resolution', title: 'Delibera Piano Casa accessibile', relevance: 7 },
    { id: 'oca', date: '2025-06-01', type: 'announcement', title: 'Terzo rapporto OCA: affitti +6,8%, salari +4,2%', relevance: 4 },
    { id: 'inchiesta', date: '2025-07-16', type: 'investigation', title: 'Inchiesta urbanistica: Sala indagato, chiesti 6 arresti', relevance: 9 },
    { id: 'olympics', date: '2026-02-06', type: 'milestone', title: 'Olimpiadi Milano-Cortina 2026', relevance: 9 },
    { id: 'archiviazione', date: '2026-11-10', type: 'investigation', title: 'Procura chiede archiviazione per Sala, Catella, Boeri', relevance: 7 },
  ],
  indicators: [
    {
      id: 'rent',
      label: 'Affitto medio nuovi contratti',
      unit: '€/mq/anno',
      note: 'dati parziali',
      points: [
        { date: '2023-12-31', value: 189 },
        { date: '2024-12-31', value: 201 },
      ],
    },
  ],
}

// ============================================================================
// Stories
// ============================================================================

/** Default landing: current term + this week's digest. */
export const MilanCurrentTerm: Story = {
  args: milan,
}

/** Ten years: semantic zoom hides low-relevance changes; terms become visible as a sequence. */
export const MilanTenYears: Story = {
  args: { ...milan, initialWindow: { from: '2016-01-01', to: '2028-01-01' }, initialDigestDays: 365 },
}

/** Since 2008: the full history of the seeded provisions. */
export const MilanFullHistory: Story = {
  args: { ...milan, initialWindow: { from: '2007-06-01', to: '2035-06-01' }, initialDigestDays: 365 },
}

/**
 * A busy week, with synthetic "(demo)" items to judge the digest's density.
 * Shows what the weekly reading mode looks like when the data pipeline is live.
 */
export const BusyWeekDemo: Story = {
  args: {
    ...milan,
    provisions: milan.provisions.map((p) =>
      p.id === 'piano-casa'
        ? {
            ...p,
            changes: [
              ...p.changes,
              { id: 'demo-1', date: '2026-12-02', type: 'actual', label: '(demo) Firmata convenzione area Via Esempio', relevance: 6 },
              { id: 'demo-2', date: '2027-02-01', type: 'planned', label: '(demo) Nuovo bando su 6 aree', relevance: 5 },
            ],
          }
        : p.id === 'erp-sfitti'
          ? { ...p, changes: [...p.changes, { id: 'demo-3', date: '2026-12-04', type: 'actual', label: '(demo) Consegnati 120 alloggi ristrutturati', relevance: 5 }] }
          : p
    ),
    events: [
      ...milan.events,
      { id: 'demo-ev', date: '2026-12-03', type: 'resolution', title: '(demo) Consiglio approva bilancio 2027', relevance: 6 },
    ],
  },
}
