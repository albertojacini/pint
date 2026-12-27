/**
 * Changes - BASE dataset
 * Links events to targets (entities, provisions, administrations)
 *
 * See "Change" in GLOSSARY.md and gov_changes in the schema for the fields.
 *
 * - event: optional, the event that records the change.
 * - targetType / targetName: what changed (a provision, initiative, entity or
 *   administration, by title or name).
 * - initiative: optional, the title of the initiative that produced the change.
 * - kind: step, postponed, cost, status, parameter or other.
 * - field, oldValue, newValue: optional, the value that moved.
 * - seen: true when date is the day Pint saw it, not the day it happened.
 * - documents: optional, the titles of the Documents that show it
 *   (knowledge-data.mjs).
 *
 * Every event has at least one change targeting the entity "Comune di Milano".
 * Some events also have changes targeting specific provisions.
 */

export const changes = [
  // Steps in the effort itself, between its lifecycle dates (those are the
  // initiative's own columns, never repeated here): the change targets the
  // initiative
  {
    targetType: "initiative",
    targetName: "Prolungamento M1 Monza-Bettola",
    kind: "step",
    type: "actual",
    date: "2023-07-20",
    description: "Approvato il progetto esecutivo del prolungamento M1",
    documents: ["Metropolitane: la rete e i prolungamenti"]
  },
  // A promise lowered: the field is the label of its intended Figure
  // (figures-data.mjs), the values plain numbers
  {
    targetType: "initiative",
    targetName: "Piano Quartieri 2026-2028",
    kind: "parameter",
    field: "Piazze riqualificate",
    oldValue: "15",
    newValue: "12",
    type: "actual",
    date: "2026-11-10",
    description: "Ridotte le piazze da riqualificare",
    documents: ["Piano Quartieri: le piazze"]
  },
  // The M1's deadline moved twice and its cost once: old and new value, as applying
  // an Edit records them, with no description
  {
    targetType: "initiative",
    targetName: "Prolungamento M1 Monza-Bettola",
    kind: "postponed",
    field: "target_on",
    oldValue: "2027-06-30",
    newValue: "2028-12-31",
    type: "actual",
    date: "2024-02-12",
    documents: ["Metropolitane: la rete e i prolungamenti"]
  },
  {
    targetType: "initiative",
    targetName: "Prolungamento M1 Monza-Bettola",
    kind: "cost",
    field: "planned_cost",
    oldValue: "118000000",
    newValue: "140000000",
    type: "actual",
    date: "2025-09-30",
    documents: ["Metropolitane: la rete e i prolungamenti"]
  },
  {
    targetType: "initiative",
    targetName: "Prolungamento M1 Monza-Bettola",
    kind: "postponed",
    field: "target_on",
    oldValue: "2028-12-31",
    newValue: "2029-12-31",
    type: "actual",
    // The page bears no date: this is the day it was fetched
    date: "2026-12-10",
    seen: true,
    documents: ["Metropolitane: la rete e i prolungamenti"]
  },
  // What the effort will change in what the entity has: the change targets the
  // provision and names the initiative that produces it
  {
    targetType: "provision",
    targetName: "Metropolitana",
    initiative: "Prolungamento M1 Monza-Bettola",
    kind: "parameter",
    type: "planned",
    date: "2029-12-31",
    description: "Apertura di 3 nuove stazioni M1 fino a Monza-Bettola"
  },
  // Announced for a day to come: it shows among what is coming in the entity
  {
    targetType: "provision",
    targetName: "Pedaggi urbani",
    kind: "parameter",
    field: "tariffa veicoli elettrici",
    oldValue: "gratuita",
    newValue: "3 €",
    type: "planned",
    date: "2027-04-01",
    description: "Area C a pagamento anche per i veicoli elettrici"
  },
  // Approvazione bilancio previsionale 2025
  {
    event: "Approvazione bilancio previsionale 2025",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-01-15",
    description: "Bilancio 2025 approvato con focus su trasporto pubblico e verde"
  },
  {
    event: "Approvazione bilancio previsionale 2025",
    targetType: "provision",
    targetName: "Partecipazione ATM",
    kind: "other",
    type: "actual",
    date: "2025-01-15",
    description: "Aumento fondi trasporto pubblico nel bilancio 2025"
  },
  // Nuova ordinanza dehors invernali
  {
    event: "Nuova ordinanza dehors invernali",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-01-22",
    description: "Aggiornamento regolamento dehors invernali"
  },
  {
    event: "Nuova ordinanza dehors invernali",
    targetType: "provision",
    targetName: "Public Space Occupation Permits (Dehors)",
    kind: "parameter",
    type: "actual",
    date: "2025-01-22",
    description: "Estensione orari consentiti per dehors invernali"
  },
  // Piano straordinario manutenzione strade
  {
    event: "Piano straordinario manutenzione strade",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-02-03",
    description: "Piano manutenzione straordinaria 120km strade"
  },
  // Consultazione pubblica su piano del traffico
  {
    event: "Consultazione pubblica su piano del traffico",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-02-18",
    description: "Aperta consultazione sul Piano Traffico 2025-2030"
  },
  {
    event: "Consultazione pubblica su piano del traffico",
    targetType: "provision",
    targetName: "Pedaggi urbani",
    kind: "other",
    type: "actual",
    date: "2025-02-18",
    description: "Piano traffico include revisione sistema pedaggi"
  },
  // Nomina nuovo assessore alla mobilità
  {
    event: "Nomina nuovo assessore alla mobilità",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-03-05",
    description: "Nominato nuovo assessore mobilità e lavori pubblici"
  },
  // Sentenza TAR su limiti Area B
  {
    event: "Sentenza TAR su limiti Area B",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-03-12",
    description: "TAR conferma legittimità restrizioni Area B"
  },
  {
    event: "Sentenza TAR su limiti Area B",
    targetType: "provision",
    targetName: "Pedaggi urbani",
    kind: "other",
    type: "actual",
    date: "2025-03-12",
    description: "Confermata legittimità limiti diesel Euro 5 in Area B"
  },
  // Approvazione regolamento piste ciclabili
  {
    event: "Approvazione regolamento piste ciclabili",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-04-08",
    description: "Nuovo regolamento rete ciclabile con corsie protette"
  },
  // Avvio cantiere Metro Linea 6
  {
    event: "Avvio cantiere Metro Linea 6",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-04-22",
    description: "Apertura cantiere Metro M6 Baggio-Porta Romana"
  },
  {
    event: "Avvio cantiere Metro Linea 6",
    targetType: "provision",
    targetName: "Partecipazione ATM",
    kind: "other",
    type: "actual",
    date: "2025-04-22",
    description: "ATM gestirà la nuova linea M6"
  },
  // Aumento frequenze ATM linee di superficie
  {
    event: "Aumento frequenze ATM linee di superficie",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-05-05",
    description: "Incremento frequenze tram e bus nelle fasce di punta"
  },
  {
    event: "Aumento frequenze ATM linee di superficie",
    targetType: "provision",
    targetName: "Partecipazione ATM",
    kind: "parameter",
    type: "actual",
    date: "2025-05-05",
    description: "Miglioramento servizio su linee tram 1, 3, 15 e bus 54, 61, 95"
  },
  // Petizione cittadina per zona 30 in centro
  {
    event: "Petizione cittadina per zona 30 in centro",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-05-20",
    description: "15.000 firme per zona 30 km/h entro i Navigli"
  },
  // Bando ATM per 200 bus elettrici
  {
    event: "Bando ATM per 200 bus elettrici",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-06-02",
    description: "Bando per 200 bus elettrici per flotta ATM"
  },
  {
    event: "Bando ATM per 200 bus elettrici",
    targetType: "provision",
    targetName: "Partecipazione ATM",
    kind: "other",
    type: "actual",
    date: "2025-06-02",
    description: "Rinnovo flotta con 200 bus elettrici"
  },
  // Dichiarazione emergenza caldo urbano
  {
    event: "Dichiarazione emergenza caldo urbano",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-06-28",
    description: "Emergenza caldo: attivati centri di raffreddamento"
  },
  // Aggiudicazione appalto riqualificazione Navigli
  {
    event: "Aggiudicazione appalto riqualificazione Navigli",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-07-10",
    description: "Appalto da 85M per riqualificazione Darsena-Navigli"
  },
  // Revisione tariffe sosta su strada
  {
    event: "Revisione tariffe sosta su strada",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-07-25",
    description: "Tariffe sosta +20% in centro, invariate in periferia"
  },
  {
    event: "Revisione tariffe sosta su strada",
    targetType: "provision",
    targetName: "Pedaggi urbani",
    kind: "other",
    type: "actual",
    date: "2025-07-25",
    description: "Aumento tariffe strisce blu in zona centrale"
  },
  // Accordo Regione-Comune su qualità aria
  {
    event: "Accordo Regione-Comune su qualità aria",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-08-14",
    description: "Protocollo Regione-Comune per misure anti-inquinamento"
  },
  // Apertura nuova pista ciclabile Loreto-Sesto
  {
    event: "Apertura nuova pista ciclabile Loreto-Sesto",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-09-08",
    description: "Inaugurata ciclabile protetta Loreto-Sesto, 7.5 km"
  },
  // Consiglio comunale approva piano dehors 2026
  {
    event: "Consiglio comunale approva piano dehors 2026",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-09-22",
    description: "Piano triennale dehors con nuovi criteri estetici"
  },
  {
    event: "Consiglio comunale approva piano dehors 2026",
    targetType: "provision",
    targetName: "Public Space Occupation Permits (Dehors)",
    kind: "parameter",
    type: "actual",
    date: "2025-09-22",
    description: "Criteri accessibilità e design aggiornati per permessi dehors"
  },
  // Estensione divieto Euro 3 benzina ad Area B
  {
    event: "Estensione divieto Euro 3 benzina ad Area B",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-10-01",
    description: "Divieto Euro 3 benzina esteso ad Area B"
  },
  {
    event: "Estensione divieto Euro 3 benzina ad Area B",
    targetType: "provision",
    targetName: "Pedaggi urbani",
    kind: "parameter",
    type: "actual",
    date: "2025-10-01",
    description: "Stop benzina Euro 3 in Area B con 50 ingressi gratuiti"
  },
  // Protesta trasportatori per restrizioni Area B
  {
    event: "Protesta trasportatori per restrizioni Area B",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-10-15",
    description: "2.000 trasportatori protestano contro restrizioni Area B"
  },
  // Stanziamento fondi riforestazione urbana
  {
    event: "Stanziamento fondi riforestazione urbana",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-11-03",
    description: "12M euro per ForestaMi: 50.000 alberi entro 2027"
  },
  // Adozione piano urbanistico zona Bovisa
  {
    event: "Adozione piano urbanistico zona Bovisa",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-11-18",
    description: "Piano rigenerazione ex-Triennale Bovisa adottato"
  },
  // Revisione policy di risposta alle crisi
  {
    event: "Revisione policy di risposta alle crisi",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-12-05",
    description: "Aggiornamento protocolli protezione civile"
  },
  // Approvazione bilancio previsionale 2026
  {
    event: "Approvazione bilancio previsionale 2026",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2025-12-18",
    description: "Bilancio 2026: 3.2 miliardi, +8% trasporto, +15% verde"
  },
  {
    event: "Approvazione bilancio previsionale 2026",
    targetType: "provision",
    targetName: "Partecipazione ATM",
    kind: "other",
    type: "actual",
    date: "2025-12-18",
    description: "Aumento 8% fondi trasporto pubblico nel bilancio 2026"
  },
  // Estensione Area C al weekend
  {
    event: "Estensione Area C al weekend",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2026-01-01",
    description: "Area C attiva 7 giorni su 7"
  },
  {
    event: "Estensione Area C al weekend",
    targetType: "provision",
    targetName: "Pedaggi urbani",
    kind: "parameter",
    type: "actual",
    date: "2026-01-01",
    description: "Area C estesa a sabato e domenica, tariffa weekend €5"
  },
  // Riforma amministrativa zone municipali
  {
    event: "Riforma amministrativa zone municipali",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2026-01-15",
    description: "Municipi con più autonomia su verde e viabilità"
  },
  // Lancio piattaforma digitale partecipazione
  {
    event: "Lancio piattaforma digitale partecipazione",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2026-02-10",
    description: "Piattaforma online per partecipazione su bilancio e urbanistica"
  },
  // Proposta di legge regionale su ZTL metropolitane
  {
    event: "Proposta di legge regionale su ZTL metropolitane",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2026-02-20",
    description: "Proposta legge per armonizzare ZTL area metropolitana"
  },
  {
    event: "Proposta di legge regionale su ZTL metropolitane",
    targetType: "provision",
    targetName: "Pedaggi urbani",
    kind: "other",
    type: "planned",
    date: "2026-02-20",
    description: "Possibile armonizzazione pedaggi a livello metropolitano"
  },
  // Inaugurazione stazione Metro M4 Linate
  {
    event: "Inaugurazione stazione Metro M4 Linate",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2026-03-03",
    description: "Stazione M4 Linate aperta, collegamento centro-aeroporto completo"
  },
  {
    event: "Inaugurazione stazione Metro M4 Linate",
    targetType: "provision",
    targetName: "Partecipazione ATM",
    kind: "other",
    type: "actual",
    date: "2026-03-03",
    description: "ATM gestisce collegamento diretto centro-Linate su M4"
  },
  // Consultazione piano clima 2030
  {
    event: "Consultazione piano clima 2030",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2026-03-15",
    description: "Consultazione pubblica Piano Clima: -55% emissioni entro 2030"
  },
  // Variazione di bilancio per emergenza maltempo
  {
    event: "Variazione di bilancio per emergenza maltempo",
    targetType: "entity",
    targetName: "Comune di Milano",
    kind: "other",
    type: "actual",
    date: "2026-03-28",
    description: "18M euro per interventi urgenti post-alluvione Niguarda"
  },
]
