/**
 * Initiatives - BASE dataset
 *
 * An initiative is an administration's effort, never the thing itself (see
 * "Initiative" in GLOSSARY.md). Field meanings: gov_initiatives in the schema.
 *
 * - entity: the one entity the initiative belongs to. An effort shared by
 *   several entities is one initiative per entity (see the two M1 rows).
 * - administration: the administration that launched it: the one in office on
 *   the day the end state was first named.
 * - targetOn: the deadline the entity is committed to today; endedOn: when it
 *   was delivered or dropped. Set endedOn only for delivered and dropped initiatives.
 * - plannedCost / actualCost: the entity's own share, committed today and spent, in
 *   whole units of currency.
 * - provisions: the provisions it creates, changes or ends. Can be empty, and
 *   can name a provision of another entity.
 * - otherNames: what else it is called, without its title. Optional.
 * - checkedOn: the day Pint last looked at it. Optional.
 * - status: announced (named by the administration, no act yet), planned,
 *   in_progress, delivered or dropped; left out when no Document states it.
 * - relevance: 1 to 4 ("Relevance" in GLOSSARY.md). Optional.
 * - firstNamedOn: the day the administration first named its end state.
 * - category: the key of its Category in the tree. Optional.
 * - Sources (gov_record_documents) are given on the Documents, in
 *   knowledge-data.mjs.
 *
 * Titles must be unique: changes refer to initiatives by title.
 * The dates and cost shares here are illustrative.
 */

export const initiatives = [
  {
    entity: 'Comune di Milano',
    administration: 'Milan City Council 2016-2021',
    title: 'MIND Milano Innovation District - Fase 1',
    tagline: 'Riqualificazione dell\'area Expo in distretto dell\'innovazione',
    description:
      'La **Fase 1** del progetto **MIND** (Milano Innovation District) ha trasformato il sito di *Expo 2015* in un polo per ricerca, innovazione e scienze della vita. Il progetto, gestito da **Lendlease**, prevede investimenti privati per *€4,5 miliardi* su *1 milione di m²*. La prima fase ha incluso l\'insediamento di **Human Technopole**, il campus di **Università Statale** e il nuovo ospedale **Galeazzi-Sant\'Ambrogio**.',
    status: 'delivered',
    relevance: 3,
    startedOn: '2019-01-01',
    targetOn: '2025-12-31',
    // Launched by the 2016-2021 administration, delivered under its successor.
    endedOn: '2025-12-31',
    provisions: [],
  },
  {
    entity: 'Comune di Milano',
    administration: 'Milan City Council 2021-2026',
    title: 'Prolungamento M1 Monza-Bettola',
    category: 'metro',
    tagline: 'Progettazione e realizzazione dell\'estensione della M1 verso Monza',
    description:
      'Il Comune di Milano cura progettazione e realizzazione del **prolungamento della linea M1** dalla stazione di *Sesto FS* fino a **Monza-Bettola**, con *3 nuove stazioni* su un tracciato di *3,3 km*. L\'investimento complessivo è di *€560 milioni*, cofinanziato da Stato, Regione Lombardia e Comune. L\'opera servirà un bacino di *200.000 residenti* e punta a ridurre di *15.000 auto/giorno* il traffico sull\'asse Milano-Monza.',
    status: 'in_progress',
    relevance: 3,
    startedOn: '2026-06-01',
    targetOn: '2029-12-31',
    plannedCost: 140_000_000, // the Comune's share of the €560M
    currency: 'EUR',
    provisions: [{ title: 'Metropolitana', effect: 'changes' }],
  },
  {
    // Regione Lombardia's own effort toward the same extension: a separate
    // initiative, related to the Comune's one through the provision they both target.
    entity: 'Regione Lombardia',
    title: 'Cofinanziamento prolungamento M1',
    category: 'metro',
    tagline: 'Quota regionale per l\'estensione della M1 verso Monza',
    description:
      'La **Regione Lombardia** cofinanzia il prolungamento della linea *M1* da Sesto FS a **Monza-Bettola**, realizzato dal Comune di Milano. Il contributo regionale copre una parte dei *€560 milioni* complessivi, insieme a Stato e Comune.',
    status: 'in_progress',
    relevance: 2,
    startedOn: '2026-06-01',
    targetOn: '2029-12-31',
    plannedCost: 120_000_000, // the Regione's share of the €560M
    currency: 'EUR',
    provisions: [{ title: 'Metropolitana', effect: 'changes' }],
  },
  {
    // The Comune's approvals and sale, not the building: the stadium itself is
    // paid for and owned by the clubs, so there is no provision to target.
    entity: 'Comune di Milano',
    administration: 'Milan City Council 2021-2026',
    title: 'Nuovo Stadio San Siro',
    otherNames: ['Nuovo Meazza'],
    checkedOn: '2026-11-20',
    tagline: 'Iter comunale per il nuovo stadio di Milan e Inter: cessione dell\'area e autorizzazioni',
    description:
      'Il Comune di Milano gestisce la **cessione dell\'area di San Siro** e l\'iter autorizzativo per il **Nuovo Stadio**: un impianto da *60.000 posti* accanto all\'attuale Meazza, con demolizione successiva dello stadio storico e creazione di un parco urbano. Il costo stimato di *€1,2 miliardi* è interamente a carico di **AC Milan** e **FC Internazionale**. Il progetto include strutture commerciali, un museo del calcio e spazi per eventi.',
    status: 'planned',
    relevance: 4,
    targetOn: '2030-09-30',
    provisions: [],
  },
  {
    entity: 'Comune di Milano',
    administration: 'Milan City Council 2021-2026',
    title: 'Piano Quartieri 2026-2028',
    tagline: 'Programma di rigenerazione per i quartieri periferici',
    description:
      'Il **Piano Quartieri** stanzia *€120 milioni* per interventi di rigenerazione in **9 quartieri periferici** di Milano, con focus su sicurezza, verde pubblico, mobilità dolce e spazi aggregativi. Ogni quartiere riceve un pacchetto personalizzato di interventi co-progettati con i residenti attraverso *assemblee pubbliche*. Il programma include la riqualificazione di *15 piazze*, la creazione di *8 nuove aree verdi* e il potenziamento dell\'illuminazione pubblica.',
    status: 'in_progress',
    relevance: 2,
    startedOn: '2026-09-01',
    targetOn: '2028-12-31',
    plannedCost: 120_000_000,
    currency: 'EUR',
    provisions: [],
  },
  {
    // Announced: the Comune named the end state, no act commits it yet, and it
    // is discussed outside the Comune's pages (see its sources).
    entity: 'Comune di Milano',
    administration: 'Milan City Council 2021-2026',
    title: 'Riapertura dei Navigli',
    category: 'urban-regeneration',
    tagline: 'Riapertura dei Navigli tombinati lungo la cerchia interna',
    status: 'announced',
    relevance: 3,
    firstNamedOn: '2022-03-15',
    provisions: [],
  },
]
