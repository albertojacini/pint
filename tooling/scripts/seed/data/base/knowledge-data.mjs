/**
 * Knowledge - BASE dataset
 * Publishers, Documents, and Artifacts demonstrating different knowledge types
 * extracted from them.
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
    text: 'Il Piano Quartieri prevedeva la riqualificazione di 15 piazze entro il 2028. Il programma aggiornato ne prevede 12 entro giugno 2029.',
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

export const artifacts = [
  {
    title: 'ATM Ridership Trends 2020-2023',
    description: 'Historical ridership data showing passenger volume trends across metro, tram, and bus services',
    artifact_type: 'evolution',
    state: 'complete',
    content: `date,metro,tram,bus,total
2020-01-01,350000,180000,420000,950000
2020-04-01,120000,65000,150000,335000
2020-07-01,280000,140000,320000,740000
2020-10-01,310000,160000,370000,840000
2021-01-01,290000,150000,340000,780000
2021-04-01,320000,165000,380000,865000
2021-07-01,340000,175000,400000,915000
2021-10-01,360000,185000,425000,970000
2022-01-01,380000,190000,445000,1015000
2022-04-01,400000,200000,470000,1070000
2022-07-01,410000,205000,480000,1095000
2022-10-01,420000,210000,490000,1120000
2023-01-01,425000,212000,495000,1132000
2023-04-01,430000,215000,500000,1145000
2023-07-01,435000,218000,505000,1158000
2023-10-01,440000,220000,510000,1170000`,
    sourceDocuments: ['ATM Service Statistics Q4 2023'],
    provisions: ['Partecipazione ATM'],
  },
  {
    title: 'ATM Revenue Breakdown 2023',
    description: 'Revenue distribution by service type and ticket category',
    artifact_type: 'distribution',
    state: 'complete',
    content: `category,revenue_euros,percentage
Metro Tickets,180500000,42.3
Tram Tickets,85000000,19.9
Bus Tickets,95000000,22.3
Subscriptions,52000000,12.2
Tourist Passes,14500000,3.4`,
    sourceDocuments: ['ATM Annual Report 2023'],
    provisions: ['Partecipazione ATM'],
  },
  {
    title: 'ATM Operational Parameters',
    description: 'Key operational configuration parameters for ATM service delivery',
    artifact_type: 'parameters',
    state: 'complete',
    content: `service_hours:
  metro_weekday: "06:00-00:30"
  metro_weekend: "06:00-01:30"
  tram_weekday: "05:30-00:00"
  bus_night_service: "00:00-06:00"

fleet_size:
  metro_trains: 147
  trams: 502
  buses: 1390
  trolleybuses: 78

network_extent:
  metro_lines: 5
  metro_stations: 113
  metro_km: 101
  tram_lines: 17
  bus_routes: 131
  service_area_sq_km: 1575

capacity:
  metro_daily_capacity: 1400000
  surface_daily_capacity: 1900000
  peak_hour_frequency_metro: "90-120 seconds"
  peak_hour_frequency_surface: "5-10 minutes"

fares:
  single_ticket: 2.20
  daily_pass: 7.60
  weekly_pass: 19.00
  monthly_pass: 39.00
  annual_pass: 330.00`,
    sourceDocuments: ['ATM Annual Report 2023'],
    provisions: ['Partecipazione ATM'],
  },
  {
    title: 'Area C Traffic Impact Analysis',
    description: 'Comprehensive analysis of Area C congestion charge effects on traffic patterns, air quality, and public transport usage since implementation',
    artifact_type: 'narrative',
    state: 'complete',
    content: `Since its introduction in January 2012, Area C has fundamentally transformed mobility patterns in Milan's historic center. The congestion charge has achieved its primary objectives of reducing vehicular traffic and improving environmental conditions while generating substantial revenue for sustainable mobility investments.

Traffic Reduction: Vehicle entries into Area C decreased by approximately 30% in the first year of operation, with sustained reductions maintained throughout subsequent years. Daily vehicle entries dropped from an average of 125,000 before implementation to 87,000 afterward. This reduction has been particularly pronounced during peak hours (7:30-9:30 and 17:00-19:00), when congestion was previously most severe.

Air Quality Improvements: Environmental monitoring stations within Area C have recorded measurable improvements in key pollutants. PM10 concentrations decreased by 18% and nitrogen dioxide (NO2) levels fell by 14% during the first three years. These improvements contribute to better respiratory health outcomes for residents and workers in the historic center.

Modal Shift: The charging scheme has accelerated the transition to more sustainable transport modes. Public transport usage in the area increased by 12%, with metro and tram services experiencing the highest growth. Bicycle traffic rose by 25%, supported by expanded cycling infrastructure. Electric and hybrid vehicle registrations in Milan increased by 340% between 2012 and 2023, partly driven by Area C exemptions for zero-emission vehicles.

Economic Impact: Local business associations initially expressed concerns about potential negative effects on commerce, but subsequent studies found no significant impact on retail activity. Tourist numbers remained stable, with improved air quality and reduced traffic potentially enhancing the visitor experience.

Revenue Allocation: Annual revenues of approximately €85 million are dedicated to sustainable mobility initiatives, including public transport improvements, cycling infrastructure, pedestrian zone enhancements, and road maintenance. In 2023, Area C funds contributed to 45 km of new bike lanes, 12 new electric bus purchases, and accessibility improvements at 28 metro and tram stations.

Compliance and Enforcement: The automated license plate recognition system maintains high compliance rates. In 2023, the system processed 28 million vehicle entries, with a violation rate of 3.2%. Fines for unauthorized access (€83-€333 depending on vehicle type and payment timing) provide additional enforcement deterrence.

Policy Evolution: The system has been refined over time based on operational experience. Initial exemptions were gradually reduced as electric vehicle adoption increased. The charge amount was adjusted from €5 (2012) to €7.50 (2024) to maintain effectiveness as economic conditions changed. Integration with Area B (a broader low-emission zone) created a comprehensive traffic management framework for the entire city.

Public Acceptance: Initial controversy has given way to broad public support. Surveys in 2023 showed 72% of Milan residents favor maintaining or expanding the charging zone, up from 51% in 2012. This acceptance reflects visible improvements in urban quality of life and successful communication about environmental and mobility benefits.

Replicability: Area C has become an international case study in urban congestion pricing. Cities including Madrid, Brussels, and Barcelona have studied Milan's implementation when designing their own schemes. The technical infrastructure, particularly the automated enforcement system, has proven reliable and cost-effective, with operational costs representing only 12% of gross revenue.`,
    sourceDocuments: ['Area C Annual Report 2023'],
    provisions: ['Pedaggi urbani'],
  },
  {
    title: 'Area C Exemption Categories',
    description: 'Breakdown of vehicle entries by exemption category',
    artifact_type: 'distribution',
    state: 'complete',
    content: `category,annual_entries,percentage,description
Paid Access,10200000,68.9,Standard paid entries
Residents,2800000,18.9,Residents within Area C
Electric Vehicles,950000,6.4,Fully electric and hydrogen vehicles
Disabled Permits,420000,2.8,Vehicles with disability permits
Motorcycles,280000,1.9,Motorcycles and scooters (exempt)
Emergency Vehicles,85000,0.6,Police ambulances fire brigade
Public Transport,65000,0.4,Buses trams official transit vehicles`,
    sourceDocuments: ['Area C Annual Report 2023'],
    provisions: ['Pedaggi urbani'],
  },
  {
    title: 'Area C Tariffe e Orari',
    description: 'Parametri operativi di Area C: tariffe di accesso, orari di applicazione, esenzioni e sanzioni',
    artifact_type: 'parameters',
    state: 'complete',
    content: `tariffa_standard: 7.50 EUR
tariffa_ridotta_serale: 2.00 EUR
tariffa_veicoli_elettrici_2026: 3.00 EUR

orari_applicazione:
  giorni: lunedì-venerdì
  esclusi: festivi
  fascia_principale: 07:30-19:30
  fascia_serale_sperimentale: 19:30-22:00

esenzioni_totali:
  - veicoli elettrici (fino al 31/12/2025)
  - veicoli ibridi plug-in (autonomia >50km)
  - motocicli e ciclomotori
  - veicoli per disabili
  - mezzi di soccorso
  - trasporto pubblico

residenti:
  accessi_gratuiti_annui: 40
  tariffa_oltre_quota: 2.00 EUR

sanzioni:
  accesso_non_autorizzato: 83-333 EUR
  mancato_pagamento: 45-180 EUR`,
    sourceDocuments: ['Area C Regulation Amendment 2024'],
    provisions: ['Pedaggi urbani'],
  },
  {
    title: 'Restrizioni Veicolari per Area',
    description: 'Tabella delle classi di veicoli ammessi/vietati in Area C e Area B, con standard emissivi e orari di applicazione',
    artifact_type: 'table',
    state: 'complete',
    content: `area,categoria_veicolo,standard_emissivo,alimentazione,divieto_dal,orario_applicazione
Area C,M1,Euro 0-3,tutti,2012-01-16,07:30-19:30 lun-ven
Area C,M1,Euro 4 diesel senza FAP,diesel,2019-02-25,07:30-19:30 lun-ven
Area C,M1,Euro 5 diesel,diesel,2022-10-01,07:30-19:30 lun-ven
Area B,M1,Euro 0-1,tutti,2019-02-25,07:30-19:30 lun-ven
Area B,M1,Euro 2,benzina,2019-02-25,07:30-19:30 lun-ven
Area B,M1,Euro 3,diesel,2019-02-25,07:30-19:30 lun-ven
Area B,M1,Euro 4 diesel senza FAP,diesel,2022-10-01,07:30-19:30 lun-ven
Area B,M2/M3,Euro 0-2,tutti,2019-02-25,07:30-19:30 lun-ven
Area B,N1/N2,Euro 0-3,diesel,2019-02-25,07:30-19:30 lun-ven`,
    sourceDocuments: ['Area C Regulation Amendment 2024'],
    provisions: ['Pedaggi urbani'],
  },
  {
    title: 'Entrate Pedaggi Urbani per Tipo',
    description: 'Evoluzione delle entrate annuali generate dai pedaggi urbani di Milano per tipologia (Area C, Area B, ZTL) dal 2012 ad oggi',
    artifact_type: 'evolution',
    artifact_origin: 'curated',
    state: 'draft',
    state_notes: 'Dati stimati in attesa di fonti ufficiali',
    content: `anno,area_c_eur,area_b_eur,ztl_eur
2012,16200000,0,2100000
2013,42000000,0,2300000
2014,45500000,0,2400000
2015,48000000,0,2500000
2016,51000000,0,2600000
2017,54000000,0,2700000
2018,58000000,0,2800000
2019,62000000,0,2900000
2020,28000000,0,1200000
2021,47000000,8500000,2100000
2022,78000000,32000000,2800000
2023,85000000,45000000,3100000`,
    sourceDocuments: [],
    provisions: ['Pedaggi urbani'],
  },
]
