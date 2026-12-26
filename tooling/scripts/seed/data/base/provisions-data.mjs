/**
 * Provisions - BASE dataset
 *
 * Only things the entity has in place (see "Provision" in GLOSSARY.md).
 * Efforts to build or change them live in initiatives-data.mjs.
 *
 * - startsOn / endsOn: the period citizens live with the provision.
 * - status must agree with those dates; seeding fails otherwise.
 * - changelog is not written here: the seeder derives it from changes-data.mjs.
 * - slug: optional; the seeder makes one from the title when it is left out.
 * - parent: the title of the Provision it sits under, of the same entity.
 * - status: left out when no Document states it (the Inventory records
 *   status only when it reads it), as on 'Autostazioni'.
 * - relevance: 1 to 4 ("Relevance" in GLOSSARY.md); left out when not judged
 *   yet, as on 'Autostazioni'.
 * - category: the key of its Category in the tree
 *   (tooling/scripts/categories/tree.mjs). Optional.
 * - Sources (gov_record_documents) are given on the Documents, in
 *   knowledge-data.mjs.
 *
 * These are sample fixtures for development. They are not kept true: real
 * Provisions are researched by the Inventory and written to prod through
 * Edits (docs/adr/0001-prod-is-the-source-of-truth.md), never loaded from here.
 */

export const provisions = [
  {
    entity: 'Comune di Milano',
    title: 'Partecipazioni',
    relevance: 3,
    slug: 'partecipazioni',
    tagline: 'Partecipazioni azionarie del Comune in società ed enti',
    description:
      'Il Comune di Milano detiene partecipazioni azionarie in diverse società che operano in settori strategici per la città, tra cui trasporto pubblico, energia, aeroporti e servizi idrici. Le partecipazioni rappresentano uno strumento di governance attraverso cui il Comune esercita controllo diretto o influenza significativa sulla fornitura di servizi pubblici essenziali.',
    types: ['ownership'],
    status: 'active',
    highlights: {
      items: [
        { label: 'Società partecipate', value: '25+' },
        { label: 'Valore stimato', value: '€3,5B' },
      ],
    },
  },
  {
    entity: 'Comune di Milano',
    title: 'Partecipazione ATM',
    relevance: 3,
    slug: 'partecipazione-atm',
    parent: 'Partecipazioni',
    tagline: 'Partecipazione azionaria al 100% in ATM, azienda trasporti pubblici',
    description:
      'The Comune di Milano holds **100% ownership** of *ATM (Azienda Trasporti Milanesi)*, the public transport company managing metro, tram, bus, and trolleybus services across Milan and **96 surrounding municipalities**.',
    analysis: `**Funziona?** ATM serve 800M+ passeggeri/anno in 96 comuni. Affidabilità migliorata nel 2024-25 con aumento frequenze metro ed elettrificazione flotta.

**Chi vince, chi perde?** Vincono: residenti (tariffe agevolate), ambiente (riduzione emissioni). Perdono: contribuenti (coprono deficit), automobilisti (minore priorità stradale).

**Quadro finanziario?** Il Comune copre i deficit operativi con sussidi. I ricavi tariffari coprono ~35% dei costi. Investimenti in Metro Linea 4 e bus elettrici.

**Come si confronta?** Simile ad altre città italiane (Torino, Roma) con proprietà municipale totale. Diverso da Londra/Parigi con privatizzazione parziale.

**Cosa sta cambiando?** Metro Linea 4 operativa, espansione bus elettrici in corso, pagamenti contactless al 60%.

**Cosa si discute?** Aumenti tariffari vs qualità servizio, negoziati sindacali, copertura zone periferiche.

**Va modificata?** Alcuni propongono privatizzazione parziale per efficienza; altri sostengono che il controllo pubblico sia essenziale per equità sociale e pianificazione urbana.

**Quali alternative?** Modello concessione (come Londra), misto pubblico-privato (come Parigi), o privatizzazione totale (rara per trasporto urbano).`,
    types: ['ownership'],
    status: 'active',
    highlights: {
      items: [
        { label: 'Ownership', value: '100%' },
        { label: 'Asset Type', value: 'Public Transport' },
        { label: 'Service Area', value: '96 Municipalities' },
      ],
    },
    console: {
      effectiveness: {
        type: 'score',
        value: 7,
        trend: 'up',
        label: 'Funziona',
        confidence: 'medium',
      },
      impact: {
        type: 'impact',
        balance: 0.3,
        winners: [
          { group: 'Residenti', detail: 'Tariffe agevolate, mobilità accessibile' },
          { group: 'Ambiente', detail: 'Riduzione emissioni, elettrificazione' },
        ],
        losers: [
          { group: 'Contribuenti', detail: 'Coprono deficit operativi' },
          { group: 'Automobilisti', detail: 'Minore priorità stradale' },
        ],
        confidence: 'medium',
      },
      financial: {
        type: 'financial',
        value: '-€200M',
        label: 'deficit/anno',
        isPositive: false,
        trend: 'stable',
        confidence: 'medium',
      },
      sentiment: {
        type: 'sentiment',
        score: 68,
        label: 'Soddisfazione utenti',
        confidence: 'medium',
      },
      activity: {
        type: 'activity',
        changesCount: 51,
        period: 'ultimo anno',
        trend: 'stable',
        confidence: 'high',
      },
      dataConfidence: {
        type: 'dataConfidence',
        level: 'medium',
        coverage: 55,
        label: 'Dati parziali',
      },
      stakeholders: {
        type: 'stakeholders',
        items: [
          {
            group: 'Utenti trasporto pubblico',
            impact: 'positive',
            size: 'large',
            detail: '800M passeggeri/anno',
          },
          {
            group: 'Dipendenti ATM',
            impact: 'positive',
            size: 'medium',
            detail: 'Stabilità occupazionale',
          },
          {
            group: 'Contribuenti',
            impact: 'negative',
            size: 'large',
            detail: 'Sussidi per deficit',
          },
          {
            group: 'Commercianti',
            impact: 'positive',
            size: 'medium',
            detail: 'Accessibilità clienti',
          },
          { group: 'Turisti', impact: 'positive', size: 'medium', detail: 'Rete capillare' },
        ],
        confidence: 'medium',
      },
      proposals: {
        type: 'proposals',
        items: [
          {
            label: 'Privatizzazione parziale',
            description:
              'Cedere il 30% delle quote ad un partner privato per migliorare efficienza e ridurre il deficit operativo',
            support: 234,
            oppose: 512,
          },
          {
            label: 'Abbonamento unico regionale',
            description:
              'Creare un unico abbonamento per tutti i trasporti della Lombardia (treni, metro, bus)',
            support: 876,
            oppose: 45,
          },
          {
            label: 'Aumentare frequenze notturne',
            description: 'Estendere il servizio metro fino alle 2:00 nel weekend',
            support: 654,
            oppose: 123,
          },
        ],
        confidence: 'medium',
      },
      community: {
        type: 'community',
        followers: 12453,
        rating: 3.8,
        ratingsCount: 4521,
        commentsCount: 892,
      },
    },
  },
  {
    entity: 'Comune di Milano',
    title: 'Pedaggi urbani',
    relevance: 4,
    slug: 'pedaggi-urbani',
    tagline:
      'Zone a traffico limitato per ridurre inquinamento e congestione con pedaggi e restrizioni.',
    description:
      "Il Comune di Milano gestisce un sistema articolato di zone a traffico limitato (ZTL) composto da **Area C** (zona centrale a pagamento con ticket da *€5*) e **Area B** (zona estesa di *128 km²* con restrizioni ambientali gratuite). Area C opera tramite **43 varchi elettronici** nella *Cerchia dei Bastioni*, mentre Area B copre il *72% del territorio comunale* escludendo i veicoli più inquinanti. Il sistema, evoluzione di *Ecopass (2008)*, mira a ridurre l'inquinamento atmosferico e finanziare il trasporto pubblico, con restrizioni progressive fino al **2030**. I risultati documentati mostrano riduzioni significative di **PM10** (**-50%** in 4 anni) e **NOx** (**-11%** annuo dal 2023).",
    analysis: `**Funziona?** Sì, con risultati significativi: PM10 ridotto del 50% in 4 anni, NOx -11% annuo dal 2023. Traffico in Area C -30% rispetto ai livelli pre-Ecopass.

**Chi vince, chi perde?** Vincono: residenti (aria più pulita, meno congestione), trasporto pubblico (€30M/anno di finanziamenti). Perdono: proprietari di veicoli vecchi costretti a cambiare, pendolari che pagano €5/giorno, piccole imprese con costi di consegna.

**Quadro finanziario?** Area C genera €30M/anno vs €6M di costi operativi. I €24M netti finanziano il trasporto pubblico. Area B non ha ricavi diretti ma riduce i costi sanitari da inquinamento.

**Come si confronta?** Ispirata a Londra/Stoccolma. Area B (128 km²) è la ZTL più grande d'Italia. Tariffa fissa (€5) più semplice del modello dinamico londinese ma meno efficiente nella gestione della domanda.

**Cosa sta cambiando?** Area C estesa a 7 giorni/settimana da gennaio 2026. Divieti progressivi: Euro 4 benzina vietati dal 2028, Euro 6 diesel D dal 2030.

**Cosa dicono i cittadini?** Opinioni divise: ambientalisti favorevoli, pendolari suburbani contrari. Referendum 2011 approvò Area C con 79% (ma affluenza 49%). Associazioni commerciali chiedono esenzioni.

**Cosa si discute?** Equità verso guidatori a basso reddito che non possono permettersi veicoli nuovi. Efficacia delle esenzioni (troppe scappatoie?). Se i ricavi debbano finanziare più trasporto pubblico o manutenzione stradale.

**Va modificata?** Critici propongono: tariffe dinamiche come Londra, orari estesi, meno esenzioni. Sostenitori del modello attuale citano semplicità e risultati provati.

**Va eliminata?** Nessun supporto mainstream per l'eliminazione. Procedure d'infrazione UE per qualità dell'aria rendono le restrizioni legalmente necessarie. Il dibattito è sulla calibrazione, non sull'eliminazione.

**Quali alternative?** Tariffazione a km (sistema MoVe-In offre questa opzione), tariffe parcheggi, tasse carburanti, divieto totale auto in centro (come alcune città UE).

**Cosa manca?** Dati correlazione qualità aria in tempo reale, studi impatto traffico spostato verso aree circostanti, analisi equità per livello di reddito.

**È a prova di futuro?** Progettata con roadmap 2030. Crescita veicoli elettrici potrebbe ridurre ricavi; potrebbe servire ristrutturazione. Obiettivi climatici probabilmente stringeranno ulteriormente le restrizioni.`,
    types: ['taxation'],
    status: 'active',
    idea: 'Urban congestion charge',
    highlights: {
      items: [
        { label: 'Estensione Area B', value: '128 km²' },
        { label: 'Tariffa Area C', value: '€5' },
        { label: 'Entrate Annuali', value: '€30M' },
        { label: 'Riduzione PM10 (4 anni)', value: '-50%' },
        { label: 'Varchi Elettronici', value: '43' },
      ],
    },
    console: {
      effectiveness: {
        type: 'score',
        value: 8,
        trend: 'up',
        label: 'Funziona',
        confidence: 'high',
      },
      impact: {
        type: 'impact',
        balance: 0.2,
        winners: [
          { group: 'Residenti centro', detail: 'Aria più pulita, meno congestione' },
          { group: 'Trasporto pubblico', detail: '€30M/anno finanziamenti' },
        ],
        losers: [
          { group: 'Automobilisti', detail: '€5/giorno pedaggio' },
          { group: 'Proprietari veicoli vecchi', detail: 'Costretti a cambiare' },
          { group: 'Piccole imprese', detail: 'Costi consegna aumentati' },
        ],
        confidence: 'high',
      },
      financial: {
        type: 'financial',
        value: '€24M',
        label: 'netto/anno',
        isPositive: true,
        trend: 'stable',
        confidence: 'high',
      },
      sentiment: {
        type: 'sentiment',
        score: 65,
        label: 'Supporto misto',
        confidence: 'medium',
      },
      activity: {
        type: 'activity',
        changesCount: 1,
        period: 'ultimo anno',
        trend: 'stable',
        confidence: 'high',
      },
      dataConfidence: {
        type: 'dataConfidence',
        level: 'high',
        coverage: 75,
        label: 'Dati buoni',
      },
      stakeholders: {
        type: 'stakeholders',
        items: [
          {
            group: 'Residenti centro',
            impact: 'positive',
            size: 'medium',
            detail: 'Meno traffico e inquinamento',
          },
          {
            group: 'Pendolari auto',
            impact: 'negative',
            size: 'large',
            detail: 'Pagano €5/giorno',
          },
          {
            group: 'Trasporto pubblico',
            impact: 'positive',
            size: 'large',
            detail: 'Più finanziamenti e utenti',
          },
          {
            group: 'Commercianti centro',
            impact: 'mixed',
            size: 'medium',
            detail: 'Meno traffico ma anche meno clienti in auto',
          },
          {
            group: 'Proprietari veicoli vecchi',
            impact: 'negative',
            size: 'medium',
            detail: 'Costretti a cambiare veicolo',
          },
          {
            group: 'Ambiente',
            impact: 'positive',
            size: 'large',
            detail: 'PM10 -50%, NOx -11%/anno',
          },
        ],
        confidence: 'high',
      },
      proposals: {
        type: 'proposals',
        items: [
          {
            label: 'Tariffe dinamiche',
            description:
              "Introdurre tariffe variabili in base all'orario e alla congestione, come a Londra",
            support: 342,
            oppose: 456,
          },
          {
            label: 'Esenzione redditi bassi',
            description: 'Creare esenzioni o riduzioni per famiglie con ISEE sotto €15.000',
            support: 723,
            oppose: 234,
          },
          {
            label: 'Eliminare Area C',
            description: 'Abolire completamente il pedaggio urbano e tornare al libero accesso',
            support: 189,
            oppose: 876,
          },
          {
            label: 'Estendere orario notturno',
            description: 'Estendere Area C fino alle 22:00 invece delle 19:30',
            support: 145,
            oppose: 567,
          },
        ],
        confidence: 'high',
      },
      community: {
        type: 'community',
        followers: 28934,
        rating: 3.2,
        ratingsCount: 15672,
        commentsCount: 3421,
      },
      ideas: {
        type: 'ideas',
        items: [
          {
            title: 'Urban congestion charge',
            description: 'Road pricing to reduce traffic and pollution in city centers',
          },
        ],
      },
    },
  },
  {
    entity: 'Comune di Milano',
    title: 'Metropolitana',
    relevance: 4,
    slug: 'metropolitana',
    parent: 'Trasporto pubblico locale',
    tagline: 'Rete metropolitana di Milano, di proprietà comunale',
    description:
      'La **rete metropolitana di Milano** è di proprietà del Comune ed è gestita da *ATM*. Conta **5 linee** (*M1, M2, M3, M4, M5*) per oltre *110 km* di tracciato e collega il centro con i quartieri periferici e diversi comuni dell\'hinterland. Le linee *M4* e *M5* sono a guida automatica. La rete è l\'asse portante del trasporto pubblico cittadino.',
    category: 'metro',
    types: ['infrastructure'],
    status: 'active',
    highlights: {
      items: [
        { label: 'Linee', value: '5' },
        { label: 'Tracciato', value: '110+ km' },
      ],
    },
  },
  // --- Hosted happenings: the dates are the days of the happening itself ---
  {
    entity: 'Comune di Milano',
    title: 'Olimpiadi Invernali Milano-Cortina 2026',
    relevance: 4,
    tagline: 'Giochi olimpici invernali ospitati a Milano e Cortina d\'Ampezzo',
    description:
      'Milano e Cortina d\'Ampezzo ospitano i **XXV Giochi Olimpici Invernali** dal *6 al 22 febbraio 2026*, seguiti dalle Paralimpiadi dal *6 al 15 marzo*. Il programma prevede interventi su **infrastrutture sportive**, mobilità e rigenerazione urbana, con un budget complessivo di *€1,5 miliardi* per il comitato organizzatore e oltre *€3 miliardi* in opere connesse. Milano ospita le gare di **pattinaggio**, **hockey su ghiaccio** e le **cerimonie** allo stadio di *San Siro*, mentre Cortina accoglie le discipline alpine e di scivolamento.',
    types: ['hosting'],
    status: 'ended',
    startsOn: '2026-02-06',
    endsOn: '2026-02-22',
    highlights: {
      items: [
        { label: 'Durata', value: '6-22 Feb 2026' },
        { label: 'Budget organizzativo', value: '€1,5B' },
        { label: 'Opere connesse', value: '€3B+' },
        { label: 'Sedi gara', value: '14' },
      ],
    },
  },
  {
    entity: 'Comune di Milano',
    title: 'Expo Milano 2015',
    relevance: 4,
    tagline: 'Esposizione universale "Nutrire il Pianeta, Energia per la Vita"',
    description:
      'Milano ha ospitato l\'**Esposizione Universale 2015** sul tema *"Nutrire il Pianeta, Energia per la Vita"*, con **145 paesi partecipanti** e oltre *21 milioni di visitatori* in sei mesi. Il sito espositivo di *1,1 km²* a Rho-Pero ha generato investimenti per *€14 miliardi* in infrastrutture, trasporti e rigenerazione urbana, inclusa la costruzione della **Metro Linea 5** e il potenziamento della rete autostradale.',
    types: ['hosting'],
    status: 'ended',
    startsOn: '2015-05-01',
    endsOn: '2015-10-31',
    highlights: {
      items: [
        { label: 'Visitatori', value: '21,5M' },
        { label: 'Paesi partecipanti', value: '145' },
        { label: 'Investimenti', value: '€14B' },
      ],
    },
  },
  {
    entity: 'Comune di Milano',
    title: 'Pre-COP26 Milano 2021',
    relevance: 2,
    tagline: 'Conferenza preparatoria alla COP26 sul clima',
    description:
      'Milano ha ospitato la **Pre-COP26** dal *30 settembre al 2 ottobre 2021*, riunendo i ministri dell\'ambiente di oltre **50 paesi** per negoziati preparatori alla conferenza di Glasgow. L\'evento si è tenuto al **MiCo** e ha incluso la *Youth4Climate*, con **400 giovani delegati** da 197 paesi che hanno presentato proposte su transizione energetica, mobilità e giustizia climatica.',
    types: ['hosting'],
    status: 'ended',
    startsOn: '2021-09-30',
    endsOn: '2021-10-02',
    highlights: {
      items: [
        { label: 'Paesi', value: '50+' },
        { label: 'Giovani delegati', value: '400' },
      ],
    },
  },
  {
    entity: 'Comune di Milano',
    title: 'Paralimpiadi Invernali Milano-Cortina 2026',
    relevance: 3,
    tagline: 'Giochi paralimpici invernali, seguito delle Olimpiadi',
    description:
      'Le **Paralimpiadi Invernali 2026** si terranno dal *6 al 15 marzo* a Milano e Cortina, con circa *700 atleti* da **45 paesi** in competizione in *6 discipline*. Milano ospiterà le gare di **para ice hockey** e le cerimonie, mentre Cortina accoglierà le discipline alpine e nordiche. L\'evento utilizza le stesse infrastrutture olimpiche, con adattamenti per l\'accessibilità.',
    types: ['hosting'],
    status: 'ended',
    startsOn: '2026-03-06',
    endsOn: '2026-03-15',
    highlights: {
      items: [
        { label: 'Atleti', value: '~700' },
        { label: 'Paesi', value: '45' },
        { label: 'Discipline', value: '6' },
      ],
    },
  },
  {
    entity: 'Comune di Milano',
    title: 'Public Space Occupation Permits (Dehors)',
    relevance: 2,
    tagline: 'Outdoor seating permits for restaurants',
    description:
      'Municipal regulation governing outdoor seating areas (*dehors*) for restaurants and bars, including **design standards**, **size limits**, seasonal permissions, and **accessibility requirements**. Permits cost *€15-30/m²* per month with a minimum pedestrian clearance of *1.5m*.',
    analysis: `**Funziona?** Tasso di conformità 92% nel 2025. 1.247 permessi attivi generano €2,2M/anno. Capacità posti esterni aumentata dell'8% in città.

**Chi vince, chi perde?** Vincono: ristoratori (+50% posti a sedere, più ricavi), vita cittadina (vivacità), Comune (entrate da canoni). Perdono: pedoni (meno spazio sui marciapiedi), residenti vicino ai locali (rumore), attività senza spazio disponibile.

**Quadro finanziario?** Canoni €15-30/m²/mese generano ~€185K/mese. Costi di gestione e controllo coperti dai ricavi dei permessi. Bilancio netto positivo per il Comune.

**Come si confronta?** Simile ad altre città italiane. Milano più permissiva dei centri storici (Firenze, Venezia) ma più restrittiva delle regole emergenziali COVID che permettevano espansione diffusa.

**Cosa sta cambiando?** Portale domande digitale lanciato ottobre 2025. Permessi pluriennali ora disponibili. Nuovi requisiti sostenibilità per materiali arredi. Linee guida per dehors riscaldati introdotte.

**Cosa dicono i cittadini?** Ristoratori vogliono canoni più bassi e orari più lunghi. Residenti lamentano rumore dopo le 22:00. Associazioni disabili chiedono controlli più rigidi sugli spazi di passaggio.

**Cosa si discute?** Equilibrio tra vitalità commerciale e diritti dei pedoni. Adeguatezza controlli rumore. Se i canoni riflettano il vero valore dello spazio pubblico. Espansioni COVID: rendere permanenti o revocare?

**Va modificata?** Proposte: canoni più alti in zone pregiate, controlli rumore più severi, verifiche accessibilità obbligatorie, restrizioni stagionali in zone residenziali.

**Quali alternative?** Pedonalizzare intere strade (elimina il conflitto), aste per i permessi (prezzi di mercato), requisiti di beneficio comunitario (orari di seduta pubblica).

**Cosa manca?** Studio impatto flussi pedonali, dati monitoraggio livelli rumore, analisi economica effetti su attività vicine.`,
    types: ['regulation'],
    status: 'active',
    highlights: {
      items: [
        { label: 'Permit Duration', value: '1-3 Years' },
        { label: 'Monthly Fee', value: '€15-30/m²' },
        { label: 'Minimum Clearance', value: '1.5m' },
      ],
    },
    console: {
      effectiveness: {
        type: 'score',
        value: 7,
        trend: 'up',
        label: 'Funziona',
        confidence: 'high',
      },
      impact: {
        type: 'impact',
        balance: 0.1,
        winners: [
          { group: 'Ristoratori', detail: '+50% posti, più ricavi' },
          { group: 'Vita cittadina', detail: 'Maggiore vivacità urbana' },
          { group: 'Comune', detail: '€2,2M/anno entrate' },
        ],
        losers: [
          { group: 'Pedoni', detail: 'Meno spazio marciapiedi' },
          { group: 'Residenti', detail: 'Rumore serale' },
        ],
        confidence: 'medium',
      },
      financial: {
        type: 'financial',
        value: '€2,2M',
        label: 'entrate/anno',
        isPositive: true,
        trend: 'up',
        confidence: 'high',
      },
      sentiment: {
        type: 'sentiment',
        score: 58,
        label: 'Opinioni divise',
        confidence: 'medium',
      },
      activity: {
        type: 'activity',
        changesCount: 50,
        period: 'ultimo anno',
        trend: 'increasing',
        confidence: 'high',
      },
      dataConfidence: {
        type: 'dataConfidence',
        level: 'medium',
        coverage: 60,
        label: 'Dati parziali',
      },
      stakeholders: {
        type: 'stakeholders',
        items: [
          {
            group: 'Ristoratori/bar',
            impact: 'positive',
            size: 'medium',
            detail: '1.247 permessi attivi',
          },
          {
            group: 'Pedoni',
            impact: 'negative',
            size: 'large',
            detail: 'Spazio ridotto sui marciapiedi',
          },
          {
            group: 'Residenti zona locali',
            impact: 'negative',
            size: 'small',
            detail: 'Rumore dopo le 22:00',
          },
          { group: 'Turisti', impact: 'positive', size: 'medium', detail: 'Atmosfera vivace' },
          {
            group: 'Disabili',
            impact: 'mixed',
            size: 'small',
            detail: '96% conformità accessibilità',
          },
          { group: 'Comune', impact: 'positive', size: 'small', detail: 'Entrate da canoni' },
        ],
        confidence: 'medium',
      },
      proposals: {
        type: 'proposals',
        items: [
          {
            label: 'Ridurre canoni',
            description:
              'Abbassare il canone del 30% per sostenere i piccoli esercizi dopo gli aumenti post-COVID',
            support: 456,
            oppose: 234,
          },
          {
            label: 'Orario chiusura anticipato',
            description: 'Obbligare la chiusura dei dehors alle 22:00 nelle zone residenziali',
            support: 312,
            oppose: 567,
          },
          {
            label: 'Spazio minimo pedoni',
            description:
              "Aumentare lo spazio minimo di passaggio da 1,5m a 2m per migliorare l'accessibilità",
            support: 289,
            oppose: 345,
          },
        ],
        confidence: 'medium',
      },
      community: {
        type: 'community',
        followers: 3421,
        rating: 4.1,
        ratingsCount: 1892,
        commentsCount: 234,
      },
    },
  },

  // Frozen on 2026-12-09 from an early Milano transport inventory: identity
  // only (title, tagline, status, parent), a Category on some.
  {
    entity: 'Comune di Milano',
    title: 'Zona a basse emissioni',
    relevance: 4,
    slug: 'zona-a-basse-emissioni',
    tagline: 'Divieto di accesso e circolazione per i veicoli più inquinanti (Area B)',
    status: 'active',
    category: 'traffic-management',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Zone a traffico limitato',
    relevance: 2,
    slug: 'zone-a-traffico-limitato',
    tagline: 'Zone in cui possono entrare solo i veicoli autorizzati',
    status: 'active',
    category: 'traffic-management',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Aree pedonali',
    relevance: 2,
    slug: 'aree-pedonali',
    tagline: 'Strade e piazze chiuse ai veicoli',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Zone 30',
    relevance: 3,
    slug: 'zone-30',
    tagline: 'Aree con limite di velocità a 30 km/h',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Sosta regolamentata',
    relevance: 3,
    slug: 'sosta-regolamentata',
    tagline: 'Sosta su strada a pagamento e riservata ai residenti',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Parcheggi pubblici',
    relevance: 2,
    slug: 'parcheggi-pubblici',
    tagline: 'Parcheggi in struttura in concessione, residenziali e di interscambio',
    status: 'active',
    category: 'parking',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Rimozione forzata',
    relevance: 2,
    slug: 'rimozione-forzata',
    tagline: 'Rimozione e custodia dei veicoli in divieto',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Partecipazione MM',
    relevance: 2,
    slug: 'partecipazione-mm',
    tagline: 'Partecipazione al 100% in MM, società di ingegneria delle linee di trasporto',
    status: 'active',
    parent: 'Partecipazioni',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Partecipazione SPV Linea M4',
    relevance: 2,
    slug: 'partecipazione-spv-linea-m4',
    tagline: 'Partecipazione al 66,67% nella società concessionaria della linea M4',
    status: 'active',
    parent: 'Partecipazioni',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Partecipazione SEA',
    relevance: 3,
    slug: 'partecipazione-sea',
    tagline: 'Partecipazione al 54,81% in SEA, la società degli aeroporti di Linate e Malpensa',
    status: 'active',
    parent: 'Partecipazioni',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Partecipazione AMAT',
    relevance: 1,
    slug: 'partecipazione-amat',
    tagline: "Partecipazione al 100% in AMAT, l'agenzia per mobilità, ambiente e territorio",
    status: 'active',
    parent: 'Partecipazioni',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Partecipazione A2A',
    relevance: 3,
    slug: 'partecipazione-a2a',
    tagline: 'Partecipazione al 25% in A2A',
    status: 'active',
    parent: 'Partecipazioni',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Partecipazione Agenzia di Bacino TPL',
    relevance: 1,
    slug: 'partecipazione-agenzia-di-bacino-tpl',
    tagline: "Quota del 40% nell'agenzia che programma il trasporto pubblico del bacino",
    status: 'active',
    parent: 'Partecipazioni',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Trasporto pubblico locale',
    relevance: 4,
    slug: 'trasporto-pubblico-locale',
    tagline: 'Reti e tariffe del trasporto pubblico urbano',
    status: 'active',
    category: 'public-transport',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Linea M1',
    relevance: 3,
    slug: 'linea-m1',
    tagline: 'Linea metropolitana M1',
    status: 'active',
    parent: 'Metropolitana',
    category: 'metro',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Linea M2',
    relevance: 3,
    slug: 'linea-m2',
    tagline: 'Linea metropolitana M2',
    status: 'active',
    parent: 'Metropolitana',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Linea M3',
    relevance: 3,
    slug: 'linea-m3',
    tagline: 'Linea metropolitana M3',
    status: 'active',
    parent: 'Metropolitana',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Linea M4',
    relevance: 3,
    slug: 'linea-m4',
    tagline: 'Linea metropolitana M4',
    status: 'active',
    parent: 'Metropolitana',
    category: 'metro',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Linea M5',
    relevance: 3,
    slug: 'linea-m5',
    tagline: 'Linea metropolitana M5, in concessione a Metro 5 S.p.A.',
    status: 'active',
    parent: 'Metropolitana',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Rete tranviaria',
    relevance: 3,
    slug: 'rete-tranviaria',
    tagline: 'Rete dei tram urbani',
    status: 'active',
    parent: 'Trasporto pubblico locale',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Rete filoviaria',
    relevance: 2,
    slug: 'rete-filoviaria',
    tagline: 'Rete dei filobus',
    status: 'active',
    parent: 'Trasporto pubblico locale',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Rete autobus',
    relevance: 3,
    slug: 'rete-autobus',
    tagline: 'Rete degli autobus urbani, con linee notturne e a chiamata',
    status: 'active',
    parent: 'Trasporto pubblico locale',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Tariffe del trasporto pubblico',
    relevance: 3,
    slug: 'tariffe-del-trasporto-pubblico',
    tagline: 'Sistema tariffario del trasporto pubblico e agevolazioni',
    status: 'active',
    parent: 'Trasporto pubblico locale',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Mobilità in sharing',
    relevance: 2,
    slug: 'mobilita-in-sharing',
    tagline: 'Biciclette, auto, scooter e monopattini in condivisione di operatori autorizzati',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Bike sharing pubblico',
    relevance: 2,
    slug: 'bike-sharing-pubblico',
    tagline: 'Servizio pubblico di biciclette in condivisione a stazioni fisse (BikeMi)',
    status: 'active',
    category: 'shared-and-electric-mobility',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Car pooling',
    relevance: 1,
    slug: 'car-pooling',
    tagline: 'Posti auto gratuiti nei parcheggi ATM per chi condivide il viaggio',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Sosta biciclette',
    relevance: 2,
    slug: 'sosta-biciclette',
    tagline: 'Rastrelliere e velostazioni',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Piste ciclabili',
    relevance: 3,
    slug: 'piste-ciclabili',
    tagline: 'Rete degli itinerari ciclabili',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Licenze taxi',
    relevance: 2,
    slug: 'licenze-taxi',
    tagline: 'Rilascio delle licenze taxi e posteggi',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Noleggio con conducente',
    relevance: 2,
    slug: 'noleggio-con-conducente',
    tagline: 'Autorizzazioni per il noleggio con conducente di auto e autobus',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Trasporto scolastico per studenti con disabilità',
    relevance: 2,
    slug: 'trasporto-scolastico-per-studenti-con-disabilita',
    tagline: 'Trasporto a scuola per studenti con disabilità',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Bus turistici',
    relevance: 1,
    slug: 'bus-turistici',
    tagline: 'Permessi e aree di sosta per gli autobus turistici',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Passi carrabili',
    relevance: 1,
    slug: 'passi-carrabili',
    tagline: "Autorizzazione all'accesso dei veicoli dalla strada alle proprietà",
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Aree di carico e scarico',
    relevance: 2,
    slug: 'aree-di-carico-e-scarico',
    tagline: 'Stalli riservati al carico e scarico delle merci',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Rete stradale',
    relevance: 3,
    slug: 'rete-stradale',
    tagline: 'Le strade comunali e la loro manutenzione',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Controllo del traffico',
    relevance: 2,
    slug: 'controllo-del-traffico',
    tagline: 'Centrale di controllo del traffico e semafori',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Illuminazione pubblica',
    relevance: 2,
    slug: 'illuminazione-pubblica',
    tagline: 'Illuminazione delle strade, gestita da A2A',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Ricarica dei veicoli elettrici',
    relevance: 2,
    slug: 'ricarica-dei-veicoli-elettrici',
    tagline: 'Punti di ricarica pubblici per veicoli elettrici',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: "Misure per la qualità dell'aria",
    relevance: 2,
    slug: 'misure-per-la-qualita-dell-aria',
    tagline: "Regolamento per la qualità dell'aria e limitazioni temporanee del traffico",
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Manomissione del suolo pubblico',
    relevance: 1,
    slug: 'manomissione-del-suolo-pubblico',
    tagline: 'Autorizzazione ai lavori che manomettono il suolo pubblico',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Zona portuale della Darsena',
    relevance: 1,
    slug: 'zona-portuale-della-darsena',
    tagline: 'Funzioni portuali delegate al Comune per la Darsena',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Mobility management',
    relevance: 1,
    slug: 'mobility-management',
    tagline: 'Coordinamento dei piani di spostamento casa-lavoro',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Infomobilità',
    relevance: 2,
    slug: 'infomobilita',
    tagline: 'Informazioni in tempo reale su traffico e mobilità',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Dissuasori di sosta',
    relevance: 1,
    slug: 'dissuasori-di-sosta',
    tagline: 'Autorizzazione a installare dissuasori a proprie spese',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Corsie riservate',
    relevance: 2,
    slug: 'corsie-riservate',
    tagline: 'Corsie riservate ai mezzi pubblici e ai veicoli autorizzati',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Strade scolastiche',
    relevance: 2,
    slug: 'strade-scolastiche',
    tagline: 'Strade chiuse al traffico negli orari di ingresso e uscita da scuola',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Trasporto scolastico',
    relevance: 2,
    slug: 'trasporto-scolastico',
    tagline: 'Scuolabus per alunni lontani da scuola e senza collegamenti diretti',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Sostegno alla mobilità',
    relevance: 2,
    slug: 'sostegno-alla-mobilita',
    tagline: 'Contributo annuale per residenti con disabilità motoria che non possono usare i mezzi pubblici',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Trasporto ai seggi elettorali per persone con disabilità',
    relevance: 1,
    slug: 'trasporto-ai-seggi-elettorali',
    tagline: 'Trasporto ai seggi per elettori con disabilità',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Trasporti eccezionali',
    relevance: 1,
    slug: 'trasporti-eccezionali',
    tagline: 'Permessi e nulla osta per i trasporti eccezionali',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Segnaletica stradale',
    relevance: 2,
    slug: 'segnaletica-stradale',
    tagline: 'Segnaletica stradale e autorizzazioni per la segnaletica privata',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Sgombero neve',
    relevance: 2,
    slug: 'sgombero-neve',
    tagline: 'Salatura e sgombero della neve da strade, marciapiedi e fermate',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Educazione stradale',
    relevance: 2,
    slug: 'educazione-stradale',
    tagline: 'Corsi di educazione stradale della Polizia Locale',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Autostazioni',
    slug: 'autostazioni',
    tagline: 'Terminal degli autobus a lunga percorrenza',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Recupero bici rubate',
    relevance: 1,
    slug: 'recupero-bici-rubate',
    tagline: 'Recupero delle biciclette rubate',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Accesso dei veicoli ai cimiteri',
    relevance: 1,
    slug: 'accesso-veicoli-ai-cimiteri',
    tagline: 'Permesso di accesso dei veicoli privati ai cimiteri',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Controlli e sanzioni stradali',
    relevance: 2,
    slug: 'controlli-e-sanzioni-stradali',
    tagline: 'Controlli, autovelox e sanzioni per le violazioni del Codice della strada',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Contrassegni per persone con disabilità',
    relevance: 2,
    slug: 'contrassegni-per-persone-con-disabilita',
    tagline: 'Contrassegno di sosta e circolazione per persone con disabilità, con aree di sosta personalizzate',
    status: 'active',
    types: [],
  },
  {
    entity: 'Comune di Milano',
    title: 'Impianti di distribuzione carburanti',
    relevance: 1,
    slug: 'impianti-di-distribuzione-carburanti',
    tagline: 'Autorizzazione comunale per installare o modificare distributori di carburanti',
    status: 'active',
    types: [],
  },
]
