/**
 * Knowledge - BASE dataset
 * Publishers, Documents, and the Artifacts built from them.
 *
 * Documents come in two shapes:
 * - the Inventory's (text, fetchedOn, obtained): a snapshot of one address,
 *   as the store writes it (tooling/scripts/inventory/store.mjs). `sources`
 *   names the Provisions and Initiatives found in it, by title: their
 *   gov_record_documents links, shown as sources on their pages.
 * - older ones with no text, the Artifacts' sources.
 */

export const sourcePublishers = [
  {
    // Special fallback publisher for documents without a known publisher
    id: '00000000-0000-0000-0000-000000000000',
    name: 'Unknown Publisher',
    description: 'Fallback publisher for documents without a known source',
    publisher_type: 'other',
    reliability_score: 0.3,
    is_active: true,
  },
  {
    name: 'Comune di Milano',
    description: 'Official website of the Municipality of Milan',
    url: 'https://www.comune.milano.it',
    // The Entity's own pages: a Document on these hosts is the Entity's own.
    entity: 'Comune di Milano',
    hosts: ['comune.milano.it'],
    publisher_type: 'official',
    language: 'it-IT',
    reliability_score: 9.5,
    update_frequency: 'daily',
    access_method: 'scrape',
    is_active: true,
  },
  {
    name: 'Regione Lombardia',
    description: 'Official website of the Lombardy Region',
    url: 'https://www.regione.lombardia.it',
    entity: 'Regione Lombardia',
    hosts: ['regione.lombardia.it'],
    publisher_type: 'administration',
    language: 'it-IT',
    is_active: true,
  },
  {
    // Outside every Entity: what an announced Initiative needs a Mention from.
    name: 'MilanoToday',
    description: 'Local news site for Milan',
    url: 'https://www.milanotoday.it',
    hosts: ['milanotoday.it'],
    publisher_type: 'news',
    language: 'it-IT',
    is_active: true,
  },
  {
    name: 'Gazzetta Ufficiale',
    description: 'Official Gazette of the Italian Republic',
    url: 'https://www.gazzettaufficiale.it',
    hosts: ['gazzettaufficiale.it'],
    publisher_type: 'gazette',
    language: 'it-IT',
    reliability_score: 10.0,
    update_frequency: 'daily',
    access_method: 'scrape',
    is_active: true,
  },
]

export const sourceDocuments = [
  {
    publisher: 'Comune di Milano',
    title: 'Area B: la zona a basse emissioni',
    url: 'https://www.comune.milano.it/aree-tematiche/mobilita/area-b',
    document_type: 'html',
    fetchedOn: '2026-12-10',
    obtained: 'fetched',
    text: "Area B è la zona a traffico limitato più estesa d'Italia: copre gran parte del territorio comunale e vieta l'accesso e la circolazione ai veicoli più inquinanti. Il divieto è in vigore dal lunedì al venerdì, dalle 7.30 alle 19.30. Le telecamere ai varchi rilevano i veicoli in ingresso.",
    sources: { provisions: ['Zona a basse emissioni', 'Zone a traffico limitato'] },
  },
  {
    publisher: 'Comune di Milano',
    title: 'Metropolitane: la rete e i prolungamenti',
    url: 'https://www.comune.milano.it/argomenti/mobilita/metropolitane',
    document_type: 'html',
    fetchedOn: '2026-12-10',
    obtained: 'browser',
    text: "La rete metropolitana di Milano conta cinque linee, dalla M1 alla M5. La M4 collega Linate a San Cristoforo. Sono in corso i lavori per il prolungamento della M1 da Sesto FS a Monza Bettola, con tre nuove stazioni.",
    sources: {
      provisions: ['Metropolitana', 'Linea M1', 'Linea M4'],
      initiatives: ['Prolungamento M1 Monza-Bettola'],
    },
  },
  {
    publisher: 'Regione Lombardia',
    title: 'Prolungamento M1: il contributo regionale',
    url: 'https://www.regione.lombardia.it/wps/portal/istituzionale/HP/DettaglioRedazionale/servizi-e-informazioni/cittadini/mobilita/prolungamento-m1',
    document_type: 'pdf',
    fetchedOn: '2026-12-11',
    obtained: 'supplied',
    text: "Regione Lombardia cofinanzia il prolungamento della linea M1 della metropolitana fino a Monza Bettola, insieme allo Stato e al Comune di Milano.",
    sources: { initiatives: ['Cofinanziamento prolungamento M1'] },
  },
  {
    publisher: 'MilanoToday',
    title: 'Navigli, il Comune rilancia la riapertura',
    url: 'https://www.milanotoday.it/attualita/navigli-riapertura.html',
    document_type: 'html',
    fetchedOn: '2026-12-11',
    obtained: 'fetched',
    text: "Il sindaco ha presentato il progetto di riapertura dei Navigli lungo la cerchia interna: cinque tratti da riportare all'acqua. Non c'è ancora una delibera né un finanziamento.",
    sources: { initiatives: ['Riapertura dei Navigli'] },
  },
  {
    publisher: 'Comune di Milano',
    title: 'Piano Quartieri: le piazze',
    url: 'https://www.comune.milano.it/aree-tematiche/quartieri/piano-quartieri',
    document_type: 'html',
    fetchedOn: '2026-12-11',
    obtained: 'fetched',
    text: 'Il Piano Quartieri prevedeva la riqualificazione di 15 piazze entro il 2028. Il programma aggiornato ne prevede 12 entro giugno 2029: 4 nel Municipio 2 e 3 nel Municipio 9, in progettazione, e 5 nel Municipio 6, con la gara in corso.',
    sources: { initiatives: ['Piano Quartieri 2026-2028'] },
  },
  {
    publisher: 'Comune di Milano',
    title: 'ATM Annual Report 2023',
    url: 'https://www.atm.it/it/AziendaGruppo/Bilancio/Documents/2023/ATM_Bilancio_2023.pdf',
    document_type: 'report',
  },
  {
    publisher: 'Comune di Milano',
    title: 'ATM Service Statistics Q4 2023',
    url: 'https://www.atm.it/it/AziendaGruppo/Dati/Q4_2023.xlsx',
    document_type: 'report',
  },
  {
    publisher: 'Gazzetta Ufficiale',
    title: 'Area C Regulation Amendment 2024',
    url: 'https://www.gazzettaufficiale.it/atto/serie_generale/caricaDettaglioAtto/originario?atto.dataPubblicazioneGazzetta=2024-02-15',
    document_type: 'legislation',
  },
  {
    publisher: 'Comune di Milano',
    title: 'Area C Annual Report 2023',
    url: 'https://www.comune.milano.it/documents/area-c-report-2023.pdf',
    document_type: 'report',
  },
]

// One table each (GLOSSARY.md, "Artifact"), of the record named, built from
// `documents`; shape and rules: tooling/scripts/research/artifacts.mjs.
export const artifacts = [
  {
    provision: 'Partecipazione ATM',
    title: 'Passeggeri medi al giorno',
    description: 'Per mezzo, trimestre per trimestre',
    type: 'series',
    as_of: '2023-12-31',
    note: 'Somma dei passeggeri per mezzo dal foglio "Passeggeri" delle statistiche di servizio.',
    documents: ['ATM Service Statistics Q4 2023'],
    content: {
      columns: [
        { key: 'period', label: 'Trimestre' },
        { key: 'metro', label: 'Metro', unit: 'passeggeri' },
        { key: 'tram', label: 'Tram', unit: 'passeggeri' },
        { key: 'bus', label: 'Autobus', unit: 'passeggeri' },
      ],
      rows: [
        { period: '2022-Q1', metro: 380000, tram: 190000, bus: 445000 },
        { period: '2022-Q2', metro: 400000, tram: 200000, bus: 470000 },
        { period: '2022-Q3', metro: 410000, tram: 205000, bus: 480000 },
        { period: '2022-Q4', metro: 420000, tram: 210000, bus: 490000 },
        { period: '2023-Q1', metro: 425000, tram: 212000, bus: 495000 },
        { period: '2023-Q2', metro: 430000, tram: 215000, bus: 500000 },
        // A hole: no Document says.
        { period: '2023-Q3', metro: 435000, tram: null, bus: 505000 },
        { period: '2023-Q4', metro: 440000, tram: 220000, bus: 510000 },
      ],
    },
  },
  {
    provision: 'Partecipazione ATM',
    title: 'Ricavi per tipo di titolo',
    type: 'breakdown',
    as_of: '2023-12-31',
    note: 'Dalla tabella dei ricavi da traffico del bilancio 2023.',
    documents: ['ATM Annual Report 2023'],
    content: {
      columns: [
        { key: 'title', label: 'Titolo di viaggio' },
        { key: 'revenue', label: 'Ricavi', unit: '€' },
        { key: 'share', label: 'Quota', unit: '%' },
      ],
      rows: [
        { title: 'Biglietti metro', revenue: 180500000, share: 42.3 },
        { title: 'Biglietti autobus', revenue: 95000000, share: 22.3 },
        { title: 'Biglietti tram', revenue: 85000000, share: 19.9 },
        { title: 'Abbonamenti', revenue: 52000000, share: 12.2 },
        { title: 'Titoli turistici', revenue: 14500000, share: 3.4 },
      ],
    },
  },
  {
    provision: 'Pedaggi urbani',
    title: 'Ingressi in Area C per categoria',
    type: 'breakdown',
    as_of: '2023-12-31',
    note: 'Dalla tabella degli ingressi annuali della relazione 2023.',
    documents: ['Area C Annual Report 2023'],
    content: {
      columns: [
        { key: 'category', label: 'Categoria' },
        { key: 'entries', label: 'Ingressi', unit: 'veicoli' },
      ],
      rows: [
        { category: 'A pagamento', entries: 10200000 },
        { category: 'Residenti', entries: 2800000 },
        { category: 'Veicoli elettrici', entries: 950000 },
        { category: 'Permessi disabili', entries: 420000 },
        { category: 'Moto e scooter', entries: 280000 },
        { category: 'Mezzi di soccorso', entries: 85000 },
        { category: 'Trasporto pubblico', entries: 65000 },
      ],
    },
  },
  {
    provision: 'Pedaggi urbani',
    title: 'Veicoli vietati per area',
    description: 'Classi di veicoli vietate in Area C e Area B, con il giorno da cui lo sono',
    type: 'table',
    as_of: '2024-02-15',
    note: "Una riga per classe, dall'allegato al regolamento.",
    documents: ['Area C Regulation Amendment 2024'],
    content: {
      columns: [
        { key: 'area', label: 'Area' },
        { key: 'standard', label: 'Classe' },
        { key: 'fuel', label: 'Alimentazione' },
        { key: 'since', label: 'Vietati dal' },
      ],
      rows: [
        { area: 'Area C', standard: 'Euro 0-3', fuel: 'tutte', since: '2012-01-16' },
        { area: 'Area C', standard: 'Euro 4 senza FAP', fuel: 'diesel', since: '2019-02-25' },
        { area: 'Area C', standard: 'Euro 5', fuel: 'diesel', since: '2022-10-01' },
        { area: 'Area B', standard: 'Euro 0-1', fuel: 'tutte', since: '2019-02-25' },
        { area: 'Area B', standard: 'Euro 2', fuel: 'benzina', since: '2019-02-25' },
        { area: 'Area B', standard: 'Euro 3', fuel: 'diesel', since: '2019-02-25' },
        { area: 'Area B', standard: 'Euro 4 senza FAP', fuel: 'diesel', since: '2022-10-01' },
      ],
    },
  },
  {
    initiative: 'Piano Quartieri 2026-2028',
    title: 'Piazze per municipio',
    type: 'table',
    as_of: '2026-12-11',
    note: "Dall'elenco delle piazze del programma aggiornato, contate per municipio.",
    documents: ['Piano Quartieri: le piazze'],
    content: {
      columns: [
        { key: 'district', label: 'Municipio' },
        { key: 'squares', label: 'Piazze' },
        { key: 'state', label: 'Stato' },
      ],
      rows: [
        { district: 'Municipio 2', squares: 4, state: 'In progettazione' },
        { district: 'Municipio 6', squares: 5, state: 'Gara in corso' },
        { district: 'Municipio 9', squares: 3, state: 'In progettazione' },
      ],
    },
  },
]
