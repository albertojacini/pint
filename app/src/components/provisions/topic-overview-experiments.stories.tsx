import type { Meta, StoryObj } from '@storybook/react'
import { TOPIC_PALETTES, TopicCards, TopicFrontPage, TopicImpactMap, TopicMasonry, type TopicOverviewProps } from './topic-overview'

const meta: Meta = {
  title: 'Provisions/TopicOverviewExperiments',
  parameters: {
    layout: 'padded',
  },
}

export default meta
type Story = StoryObj

// ============================================================================
// Milan · Casa — sample data
// Reach/depth scores are editorial guesses for the prototype. Figures partly
// from the Dec 2026 deep-research run (quota ERS, Piano Casa, ERP recovery,
// morosità, OCA), partly illustrative (student housing, Covid rent support).
// ============================================================================

const milanCasa: TopicOverviewProps = {
  state: {
    topic: 'Casa',
    entity: 'Milano',
    headline: 'Affitti +6,8% · salari +4,2%',
    headlineContext: 'Variazione 2024 · affitto medio nuovi contratti 201 €/mq/anno · fonte: Politecnico, Rapporto OCA',
    takeaway: 'Il divario si allarga',
    takeawayTone: 'negative',
    background: [
      { label: 'Inchiesta urbanistica 2025', tone: 'negative' },
      { label: 'PGT in revisione' },
    ],
  },
  totalMeasures: 10,
  measures: [
    {
      id: 'ers-40',
      explanation: 'I grandi cantieri devono destinare il 40% delle nuove case all’edilizia sociale, metà in affitto.',
      forWhom: 'Chi cerca casa sotto prezzo di mercato',
      shortTitle: 'Quota case sociali 40%',
      title: 'Quota obbligatoria di case sociali',
      tense: 'active',
      oneLiner: 'Nei grandi cantieri, il 40% delle nuove case deve essere sociale, metà in affitto.',
      figure: { value: '40%', label: 'delle case nei progetti sopra 10.000 mq' },
      reach: 3,
      depth: 4,
      period: 'dal 2020',
      budgetEur: null,
      verdict: { tone: 'unknown', label: 'Efficacia: dati assenti', confidence: 'none' },
    },
    {
      id: 'erp-sfitti',
      explanation: 'Il Comune ristruttura 2.500 case popolari vuote entro il 2027 per riassegnarle.',
      forWhom: 'Famiglie in graduatoria ERP',
      shortTitle: 'Case popolari sfitte',
      title: 'Recupero case popolari sfitte',
      tense: 'active',
      oneLiner: 'Ristruttura e riassegna case popolari vuote del Comune.',
      figure: { value: '2.500', label: 'alloggi entro il 2027' },
      reach: 2,
      depth: 5,
      period: '2025 → 2027',
      budgetEur: 71_000_000,
      verdict: { tone: 'mixed', label: 'In corso, obiettivi autodichiarati', confidence: 'low' },
    },
    {
      id: 'studentato',
      explanation: 'Il villaggio delle Olimpiadi diventa una residenza da 1.700 posti letto.',
      forWhom: 'Studenti universitari',
      shortTitle: 'Studentato Villaggio',
      title: 'Studentato ex Villaggio Olimpico',
      tense: 'active',
      oneLiner: 'Il villaggio delle Olimpiadi diventa residenza universitaria.',
      figure: { value: '1.700', label: 'posti letto' },
      reach: 2,
      depth: 4,
      period: 'dal 2026',
      budgetEur: null,
      verdict: { tone: 'mixed', label: 'Canoni fino a 1.065 €', confidence: 'low' },
    },
    {
      id: 'concordato',
      explanation: 'Il proprietario affitta sotto mercato e paga meno tasse; 4.471 contratti nel 2024.',
      forWhom: 'Inquilini e piccoli proprietari',
      shortTitle: 'Canone concordato',
      title: 'Canone concordato',
      tense: 'active',
      oneLiner: 'Affitti sotto mercato in cambio di sconti fiscali al proprietario.',
      figure: { value: '4.471', label: 'contratti nel 2024 (raddoppiati)' },
      reach: 2,
      depth: 3,
      period: 'in vigore',
      budgetEur: null,
      verdict: { tone: 'mixed', label: 'Cresce, ma i canoni si avvicinano al mercato', confidence: 'medium' },
    },
    {
      id: 'morosita',
      explanation: 'Fino a 8.000 € per coprire gli arretrati di chi ha perso il reddito ed evitare lo sfratto.',
      forWhom: 'Inquilini a rischio sfratto',
      shortTitle: 'Affitti non pagati',
      title: 'Aiuto per affitti non pagati',
      tense: 'active',
      oneLiner: 'Copre gli arretrati di chi ha perso il reddito, per evitare lo sfratto.',
      figure: { value: '8.000 €', label: 'massimo per famiglia' },
      reach: 1,
      depth: 5,
      period: 'dal 2014',
      budgetEur: 2_500_000,
      verdict: { tone: 'unknown', label: 'Beneficiari a Milano: dati assenti', confidence: 'none' },
    },
    {
      id: 'premialita',
      explanation: 'Vicino a 20 fermate e piazze si può costruire di più se si fanno case accessibili.',
      forWhom: 'Costruttori, indirettamente chi cerca casa',
      shortTitle: 'Bonus volumetrico',
      title: 'Bonus volumetrico per housing sociale',
      tense: 'active',
      oneLiner: 'Vicino alle fermate si può costruire di più se si fanno case accessibili.',
      figure: { value: '20', label: 'nodi e piazze interessati' },
      reach: 2,
      depth: 2,
      period: 'dal 2020',
      budgetEur: null,
      verdict: { tone: 'unknown', label: 'Efficacia: dati assenti', confidence: 'none' },
    },
    {
      id: 'piano-casa',
      explanation: '10.000 case in affitto a circa 400 €/mese su terreni comunali, entro il 2034.',
      forWhom: 'Lavoratori con 1.500–2.500 € al mese',
      shortTitle: 'Piano Casa',
      title: 'Piano Casa accessibile',
      tense: 'planned',
      oneLiner: 'Case in affitto a canone calmierato su terreni comunali, per chi guadagna 1.500–2.500 €.',
      figure: { value: '10.000', label: 'case a ≤ 400 €/mese (60 mq)' },
      reach: 4,
      depth: 5,
      period: '2024 → 2034',
      budgetEur: 2_000_000_000,
      verdict: { tone: 'negative', label: 'Primo bando debole', confidence: 'low' },
    },
    {
      id: 'pgt-revisione',
      explanation: 'Proposta di estendere l’obbligo di case sociali anche ai cantieri sotto 10.000 mq.',
      forWhom: 'Chi cerca casa sotto prezzo di mercato',
      shortTitle: 'Quota cantieri medi',
      title: 'Quota sociale anche nei cantieri medi',
      tense: 'planned',
      oneLiner: 'Estendere l’obbligo di case sociali ai progetti sotto 10.000 mq.',
      figure: { value: '20–40%', label: 'ipotesi a scaglioni' },
      reach: 3,
      depth: 3,
      period: 'annunciata 2023',
      budgetEur: null,
      verdict: { tone: 'unknown', label: 'Stato incerto dopo l’inchiesta', confidence: 'none' },
    },
    {
      id: 'ers-35',
      explanation: 'La prima versione dell’obbligo: 35% di case sociali nei grandi cantieri, poi alzata al 40%.',
      forWhom: 'Chi cerca casa sotto prezzo di mercato',
      shortTitle: 'Quota 35% (2012)',
      title: 'Quota case sociali al 35%',
      tense: 'ended',
      oneLiner: 'La prima versione dell’obbligo, poi alzata al 40%.',
      figure: { value: '35%', label: 'nei progetti sopra 10.000 mq' },
      reach: 3,
      depth: 3,
      period: '2012 – 2020',
      budgetEur: null,
      verdict: { tone: 'unknown', label: 'Efficacia: dati assenti', confidence: 'none' },
    },
    {
      id: 'covid-affitto',
      explanation: 'Aiuto straordinario sull’affitto per chi ha perso reddito durante la pandemia.',
      forWhom: 'Inquilini colpiti dal Covid',
      shortTitle: 'Affitto Covid',
      title: 'Contributo affitto emergenza Covid',
      tense: 'ended',
      oneLiner: 'Aiuto una tantum per chi ha perso reddito durante la pandemia.',
      figure: { value: '2020–21', label: 'bandi straordinari' },
      reach: 3,
      depth: 2,
      period: '2020 – 2021',
      budgetEur: 30_000_000,
      verdict: { tone: 'unknown', label: 'Dati illustrativi', confidence: 'none' },
    },
  ],
}

// ============================================================================
// Stories
// ============================================================================

function Note() {
  return (
    <p className="mb-3 max-w-3xl text-xs text-muted-foreground">
      Prototype. Reach and depth scores are editorial guesses. Figures partly from the deep-research run, partly
      illustrative (student housing, Covid rent support, budgets). Not verified.
    </p>
  )
}

export const SideBySide: Story = {
  render: () => (
    <div>
      <Note />
      <div className="grid gap-6 2xl:grid-cols-[3fr_2fr]">
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-muted-foreground">A + D · Front page (problem → response)</h4>
          <TopicFrontPage {...milanCasa} />
        </div>
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-muted-foreground">B · Impact map</h4>
          <TopicImpactMap {...milanCasa} />
        </div>
      </div>
    </div>
  ),
  parameters: { layout: 'fullscreen' },
  decorators: [(Story) => <div className="p-6"><Story /></div>],
}

export const FrontPage: Story = {
  render: () => (
    <div className="max-w-5xl">
      <Note />
      <TopicFrontPage {...milanCasa} />
    </div>
  ),
}

export const ImpactMap: Story = {
  render: () => (
    <div className="max-w-2xl">
      <Note />
      <TopicImpactMap {...milanCasa} />
    </div>
  ),
}

/** Simplified: one sequence of uniform cards, colour intensity = relevance. */
export const SimplifiedCards: Story = {
  render: () => (
    <div className="max-w-5xl">
      <Note />
      <TopicCards {...milanCasa} />
    </div>
  ),
}

/** Masonry tiles with impact score, default palette (Salvia). */
export const Masonry: Story = {
  render: () => (
    <div className="max-w-5xl">
      <Note />
      <TopicMasonry {...milanCasa} />
    </div>
  ),
}

/** Same masonry in every palette, stacked for comparison. */
export const MasonryPalettes: Story = {
  render: () => (
    <div className="max-w-5xl space-y-14">
      <Note />
      {TOPIC_PALETTES.map((p) => (
        <div key={p.name} className="space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Palette · {p.name}</h4>
          <TopicMasonry {...milanCasa} palette={p} />
        </div>
      ))}
    </div>
  ),
}
