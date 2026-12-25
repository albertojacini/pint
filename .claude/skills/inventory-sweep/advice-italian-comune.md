# Where to look: an Italian comune

Advice for the Find step when the Entity is an Italian comune. It is a starting point, free to edit: a place that turns out wrong, missing or better found elsewhere is corrected here after the Sweep that learnt it, and the user is told at approval.

Each row is a kind of place, with what it tends to yield. A Sweep puts on its Checklist the rows that can hold things of its root Category; most rows serve every root, read for that root's part.

## Places

| Place | What it yields | Where |
|---|---|---|
| Service catalogue | Instruments, permits, services | `/servizi` on the comune's site, one page per procedure. Triage by title; open one page per instrument and collapse the rest into it. Things of a root also sit under other topics (school, welfare, local police, environment, participation): read the service list of every topic for them. For Milano, `/servizi?category=<id>&delta=100` lists one topic's services on one page; the id is in the topic page's "Vedi tutti i servizi" link (`33654` is environment and animals, `33693` welfare and health) |
| Topic pages | Named zones, plans, projects, works under way | `/argomenti` on the comune's site. Open the pages beneath a topic page too: for Milano, `/argomenti/ambiente-e-animali/progetti-per-il-verde` has one per green project. Milano has no `/argomenti/salute`: health sits under `/argomenti/welfare` |
| Business portal | Permits and notices for businesses, markets, shops | The comune's portal for businesses (for Milano, `fareimpresa.comune.milano.it`) |
| Theme portals | Projects and calls missing from the topic pages | The comune's own portals on one theme (for Milano, `economiaelavoro.comune.milano.it`; for air and climate, `www.comune.milano.it/web/milano-cambia-aria`): open the category pages too, the main list leaves projects out |
| Food policy pages, pages on EU-funded projects | Programmes whose measures are Provisions or Initiatives one by one | The comune's site (for Milano, EU projects are under `/amministrazione/progetti-ue`, `progetti-in-corso` and `progetti-conclusi`); serve economy, environment and social protection |
| Register of regulations | Regulations | `/amministrazione/regolamenti-comunali`. Instruments set by resolution are absent from it |
| Owned companies and supervised bodies | Ownership stakes; sales, new stakes and reorganisations | Amministrazione Trasparente > Enti controllati (art. 22 D.Lgs. 33/2013), and the yearly plan for the comune's holdings (art. 20 D.Lgs. 175/2016) |
| Report on local public services | Contracted services | Amministrazione Trasparente > Bandi di gara e contratti (art. 30 D.Lgs. 201/2022). Often an image-only PDF: ask the user for a text copy when it reads empty |
| DUP, strategic and operational sections | Instruments and efforts, mixed; much of it directions with no end state | Amministrazione Trasparente > Bilanci. Large: read the mission of the root (Missione 10 is transport, 15 labour, 12 social protection, 4 education; for Milano, health is in Missione 1, under Welfare e Salute, and Missione 12, while Missione 13 covers only animals), then search the whole text for the root's subjects, since things sit in other missions too |
| Programme of public works | Public works: every work of €150,000 or more, with its CUP, cost and year | Amministrazione Trasparente > Opere pubbliche (art. 37 D.Lgs. 36/2023). One line per lot: lots are names of one Initiative. Store the CUP in `external_ids` as `cup` |
| Programme of purchases of goods and services | Tenders for services and concessions | Amministrazione Trasparente > Bandi di gara e contratti (same article) |
| Funded-project lists | Works and projects with cohesion or recovery-plan money | The comune's PNRR page; `italiadomani.gov.it`, `opencoesione.gov.it` and `opencup.gov.it` searched by the comune. A CUP here is the surest match there is |
| Mayor's programme for the term | What a term set out to do: the first naming of many end states | Linee programmatiche di mandato (art. 46 D.Lgs. 267/2000), among the council's acts at the start of each term |
| End-of-term report | What a past term delivered or dropped | Relazione di fine mandato (art. 4 D.Lgs. 149/2011), in Amministrazione Trasparente under each past term |
| Resolutions of the council and the executive | Acts that commit the comune to an effort | The comune's register of acts (delibere di Consiglio e di Giunta), searched by the effort's name |
| Open data portal | Assets, zones, the names of small things | The comune's CKAN portal: `package_search?fq=groups:<theme>&rows=300` by DCAT theme (`tran` transport, `educ` education, `soci` society, `heal` health). Open the files that list zones for their names. Space the calls: portals rate-limit |
| Operators' own sites | Operated services, projects they build for the comune | The menus of services and the project lists of each owned company that works in the root. A sitemap page gives them all at once (for Milano's waste and street cleaning, `https://www.amsa.it/sitemap.html`) |
| Agencies' project lists | Pilots, studies, projects with European money | The site of each agency of the comune in the root (for Milano, AMAT for mobility and environment, AFOL for labour). Most rows are studies |
| Wikipedia and Wikidata | Networks, history, groupings, external ids | The city's article for the root's subjects (Italian first) and their categories; Wikidata in one SPARQL query by operator `P137` and part-of `P361` (`P131` is rarely set). Outside the Entity's pages: also where an announced Initiative is shown to be discussed on its own |
| Press | Announced efforts discussed on their own | Local newspapers' pages on a named effort, found by web search. Only to show an announced Initiative is discussed outside the comune's pages |

## Where things are shown inside others

Parents are decided in Resolve from what Documents say, never from a list here. These places tend to say it, so read them with that in mind and keep it in the context of the Mentions: the sections of a topic page (`/argomenti/<topic>` lists the services of one asset or agency together), the page of an agency or desk (what is granted through it), a regulation's title (which asset it governs), the open data file of an asset (its parts), the regional law that names the kinds of a service.

## The obvious assets

Sources list what is new or needs a permit and stay silent on what everyone takes for granted. When the root has such assets (for a city's transport: roads, pavements, road signage, traffic lights, street lighting, public transport stops, bridges and underpasses, public car parks; for education: school buildings; for culture: civic libraries and museums), add one entry, "Obvious assets", and look for a Document naming each.

## APIs

To be used before the pages of the same source ([find.md](find.md), "How to get at a source").

| Source | API | Good for |
|---|---|---|
| Wikipedia articles | None to call: `documents fetch` on the article's normal address (`https://it.wikipedia.org/wiki/<title>`) goes through Wikipedia's API by itself, infobox and tables included, and waits when asked to | Opening dates, history, networks |
| Wikipedia, finding articles | `https://it.wikipedia.org/w/api.php?action=query&format=json&list=search&srsearch=<words>`; the articles of a category: `list=categorymembers&cmtitle=Categoria:<name>&cmlimit=500` | The titles to collect |
| Wikidata | `https://query.wikidata.org/sparql?format=json&query=<SPARQL>` | External ids, everything by one operator |
| Open data portal (CKAN) | `https://dati.comune.milano.it/api/3/action/package_search?q=<words>&rows=<n>`, or `fq=groups:<theme>`; another comune's portal usually answers at the same path | Assets, zones, names of small things |
| OpenCoesione | `https://opencoesione.gov.it/it/api/progetti/?format=json&territorio=milano-comune&tema=<theme>` (`trasporti`, ...) | Projects with cohesion money: CUP, title, total cost, payments, progress |
| Milano's document repository (Nextcloud) | `curl -X PROPFIND -H 'Depth: 1' https://repository.comune.milano.it/public.php/dav/files/<share token>/` lists a public share's files; each is fetched at its own address under it | Budget and plan annexes shared as a folder |
| Milano's register of resolutions | `https://delibere.comune.milano.it/search?advanced_search=true&search_term=<words>&exact_phrase=1` (HTML, plain `curl` works); each act at `/documents/<id>`, with its date and the day it became enforceable, and its texts at `/api/attachments/download/<id>`, which `documents fetch` reads | Council and Giunta acts by the words of their title: days of approval, first namings |
| Open data portal, inside a file | `https://dati.comune.milano.it/api/3/action/datastore_search?resource_id=<id>&q=<word>` | One row of a large file |
| Lombardia open data (Socrata) | `https://www.dati.lombardia.it/resource/<dataset>.json?<field>=<value>` (in `documents fetch`, write `$select` as `%24select`); `wf88-efwu` lists the Distretti del commercio | Regional registers |
| OpenCoesione, one project | The project's own JSON, from the list above: `fasi_procedurali` has the planned and actual days of design, works and testing | Start and end of works |
| CORDIS | `https://cordis.europa.eu/project/id/<id>?format=json` | An EU project's days, budget and EU share |
| TED | `POST https://api.ted.europa.eu/v3/notices/search` with `{"query":"FT~\"<words>\"","fields":["publication-number","publication-date"],"limit":20}`; `documents fetch` reads `https://ted.europa.eu/it/notice/<number>/html` | Large tenders and awards |
| Wayback Machine | `https://web.archive.org/cdx/search/cdx?url=<address>*&fl=timestamp,original&collapse=urlkey` lists copies (old Comune news: `www.comune.milano.it/wps/portal/ist/it/news`, `matchType=prefix`); `https://web.archive.org/web/<timestamp>id_/<address>` gives the raw page | Releases before 2019, sites that are gone (`bilanciopartecipativo.comune.milano.it`) |
| CIIP (WordPress) | `https://ciip-consulta.it/wp-json/wp/v2/posts?categories=34&_fields=date,title,link` | Milano's Centro per la cultura della prevenzione, safety at work |

Space the calls: these are shared services.

## Fetching

`comune.milano.it` has no public API known to us, and refuses plain fetchers; `pnpm inventory documents fetch` reads it with a browser's identity. A scanned resolution can come back as its stamps only: run text recognition on it and supply the text. A page that answers 404 on `www.comune.milano.it` may survive at the same path on `www2.comune.milano.it`. Fare Impresa's detail pages are best reached from the links of their section page: some answer only under `/home/<section>/<slug>`, some only without `/home`. Pages that build their content with scripts come back nearly empty: when no API gives the same thing, read those through the user's browser.

More ways in: `servizicrm.comune.milano.it/centro-supporto/KA-<number>/` has the Comune's short answers on each service. Pages of `milano-cambia-aria` moved from `/-/<slug>` to `/w/<slug>`. The city plan's PDFs are read at `pgt.comune.milano.it`, without `www`. An act's `/documents/<id>` page states "Eseguibile dal <date>", which can be quoted. Lombardy's laws are readable at `bosettiegatti.eu`: the Region's own site refuses fetching and its refusal page can be stored as if it were the law. `web.archive.org` often answers 429: space the calls.
