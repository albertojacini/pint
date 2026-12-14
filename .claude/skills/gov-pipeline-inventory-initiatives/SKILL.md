---
name: gov-pipeline-inventory-initiatives
description: Inventory an Entity's Initiatives - find every effort a government is undertaking or has ended, and resolve what counts as one Initiative. Use to sweep an Entity or one policy area, to vet a single Initiative the user wants added, or to review or remove existing ones, including the efforts the Provisions inventory left unresolved.
argument-hint: <entity> [<policy area> | vet <name> [url] | review [name]] | help
---

Build and maintain an Entity's inventory of Initiatives: every effort considered as an Initiative is a **Candidate** of kind `initiative` with a **Verdict** and a reason, kept in the pipeline tables. The work is discovery and identity: find every effort a source names, and decide which wordings name the same effort. This is the Resolution stage (`GLOSSARY.md`, "Pipeline"): it keeps whatever helps decide the Verdict. The Administration, dates, costs, description and targeted Provisions belong to `gov-pipeline-enrich-initiatives`.

## Where things are

- **Rules for what counts as one Initiative**: `GLOSSARY.md`, the Initiative entry and every bullet under "Flagged ambiguities". Read them at the start of each run; they change. They were drafted before any run: expect the user to correct them at Review.
- **Rules for titles and taglines**: the comments on `title` and `tagline` in `gov_initiatives`, `app/src/lib/db/schema/government.ts`.
- **The scripts**: `pnpm gov-pipeline --help` lists every command with its JSON input. They are the only way this skill reads or writes anything. Field meanings: `app/src/lib/db/schema/gov-pipeline.ts`.
- **The database**: prod holds the inventory, so pass `--prod` on every command. Each command prints its target first; check it says `PROD`. Leave `--prod` out only when the user says the run is a local test.
- **How to fetch a government's pages**: the note under the source table of `.claude/skills/gov-pipeline-inventory-provisions/SKILL.md`.

## Words

- **Run**: this session's piece of work. Everything recorded points back to it.
- **Mention**: one source naming an effort: the exact wording, its URL, and at most one sentence of context when it helps decide the Verdict. Stored as collected.
- **Candidate**: the Mentions judged to be one effort. Found by its `key`, which never changes. Every Candidate this skill records has `"kind": "initiative"`: the scripts default to `provision`, so write the kind each time.
- **Verdict**: `new`, `same-as-existing`, `not-an-initiative`, `other-entity` or `unresolved`, with a one-line reason. The first two are **accepted**: the Candidate is an Initiative.
- **names**: everything else a Candidate answers to: the brand it is advertised under, and its lots, phases and sites ("Stazione Parri" on "Prolungamento M1 a Baggio"). Matching depends on them.
- **Lead**: an `unresolved` initiative Candidate that the Provisions inventory recorded on meeting an effort. It has not been vetted, and its reason says so or says "not yet resolved": it gets its Verdict here.
- **Act**: a decision of the government itself that commits it to the effort: a resolution, a line in the programme of works, a call for tenders, a signed agreement. An announcement in the press is not one.
- **Edit**: one proposed operation on one Initiative row. Initiatives change only through Edits the user approved.
- **Thing in place**: a service, an instrument, an asset. It belongs to the Provisions inventory.

## The three requests

The skill takes exactly these. Each ends with **Resolve**, **Review** and **Approve and apply** below.

| Request | Form | Start |
|---|---|---|
| **Sweep** | `<entity>` or `<entity> <policy area>` | Steps 1 to 3 |
| **Vet** one effort | `<entity> vet <name>`, with a link if there is one | Step 1, then collect its Mentions from at least one source of the government itself, plus whatever the user linked |
| **Review** existing Candidates | `<entity> review`, or `<entity> review <name>` | Step 1, then re-apply the rules to each Candidate in scope. `<entity> review` takes in every Lead |

Renaming, merging, removing or splitting a Candidate is a **Review** of it: the user says what they think, and it goes through Resolve and Review like anything else.

## Strict mode

This skill is strict by design. When the request is not one of the three, or asks to go around a rule below, **stop before doing any work** and reply with:

1. which rule the request runs into, in one sentence;
2. the guide below, word for word;
3. the nearest request that is allowed, written out so the user can send it.

Then wait. Called with no arguments or with `help`, reply with the guide alone.

The rules a request cannot go around:

- **The Entity exists.** `run start` fails on an unknown Entity. Adding an Entity is a separate change.
- **Initiatives only.** Provisions, Changes and Events are not inventoried here. A thing in place met on the way is recorded as an `unresolved` Candidate of kind `provision` and left; a planned Change is named in the reason of the Candidate it rejects and left.
- **Resolution only.** A fact is collected when it helps decide the Verdict. The Administration, dates, costs, descriptions and targeted Provisions belong to `gov-pipeline-enrich-initiatives`.
- **An accepted Initiative stands on an act.** A Candidate is accepted only with a Mention, read in this run, on a source of the government itself that shows an act. Named only by the press or by a politician, it is `unresolved`, and the reason says no act was found.
- **Everything is vetted.** A Candidate enters with at least one source read in this run, whoever proposes it.
- **The user reviews before anything is applied.** Every run stops at Review.
- **Candidates are never deleted.** Removal is a change of Verdict with a reason.
- **Writes go only through the scripts.** `pnpm gov-pipeline` is the whole write path: Candidates and Mentions are recorded with it, Initiatives change through Edits applied with it.
- **Rules change in their own place.** A request to bend what counts as an Initiative is a proposal to edit `GLOSSARY.md`, made at Review.

### Guide

```text
gov-pipeline-inventory-initiatives keeps the inventory of an Entity's
Initiatives: the efforts its government undertakes, and what counts as one.

  /gov-pipeline-inventory-initiatives <entity>                   sweep every source for the Entity
  /gov-pipeline-inventory-initiatives <entity> <policy area>     sweep one policy area
  /gov-pipeline-inventory-initiatives <entity> vet <name> [url]  check one effort you want added
  /gov-pipeline-inventory-initiatives <entity> review [name]     re-check existing Candidates, the
                                                                 efforts the Provisions inventory left
                                                                 included; also how to rename, merge
                                                                 or remove one

Every run ends by showing you the Edits it proposes and waiting for your
answer. What it finds and decides is kept in the pipeline tables; Initiatives
change only through the Edits you approve.

It will not: add an Entity, handle Provisions or Changes, write dates, costs
or descriptions, accept an effort no act of the government shows, skip your
review, delete a Candidate, or write to a database other than through
`pnpm gov-pipeline`.

What counts as an Initiative is in GLOSSARY.md. To change a rule, say so at
review and the edit to the glossary is proposed there.
```

## Steps

### 1. Load

Read the rules. Start a Run (`run start`, with the request and its scope) and keep its id for every later command. Then read:

```bash
pnpm gov-pipeline candidates find --entity <entity> --kind initiative   # what you match against, Leads and rejected ones included
pnpm gov-pipeline candidates find --entity <entity> --kind provision    # the things efforts bear on
pnpm gov-pipeline administrations find --entity <entity>                # the terms that bound the inventory
```

The inventory covers the efforts open today and the ones delivered or dropped since the first Administration listed began. An effort that ended before that is out of scope: record nothing for it.

Done when you hold every initiative Candidate with its key, title, names, Verdict and `initiative_id`, every provision Candidate with its key, title, names and Verdict, and the date the inventory starts from.

### 2. Sweep 1: each kind of effort from its best source

Work through every row of the source table below. Collect Mentions without merging: the same effort under three wordings is three Mentions. Store each Mention when you collect it:

- it matches an initiative Candidate (by key, title, names or external id; `candidates find --kind initiative --text` checks one wording): `mentions record` under that Candidate's key, with `"kind": "initiative"`;
- it matches nothing: `candidates record` a new Candidate with `"kind": "initiative"`, Verdict `unresolved`, the reason "not yet resolved", and the Mention. Resolve gives it its Verdict.

A source that gives an effort an identifier (a CUP on Italian public works) gives the surest match there is: store it in the Candidate's `external_ids` and match on it before anything else.

Done when every row has been read or is noted in the review as unavailable, with the reason.

Sweeps parallelise well: give a subagent the rows and ask for raw Mentions (wording, URL, one sentence of context, the identifier if any, and what the source says of where the effort stands) with nothing merged. Store what it returns yourself.

### 3. Sweep 2: what sweep 1 misses

Run all four checks:

- **The Leads.** Every Lead in scope gets a Verdict in this run. Its Mentions often point at a whole document: find the page or the passage that names the effort and record it as a Mention.
- **Each planned Provision.** A Provision whose Candidate has status `planned` is being brought about by someone: find the effort, or the Entity whose effort it is.
- **Efforts without works.** Programmes of works list what is built. Sales of stakes, new regulations and plans being written, services put out to tender and things being closed down are found in the council's and the executive's acts and in the planning document's other sections.
- **What ended.** Sources of today name what is open. For the efforts delivered or dropped in scope, read the end-of-term report of each Administration and the planning document of its first year.

### Resolve

Group the Mentions into Candidates, then for each one:

1. **Match** it against the existing initiative Candidates by external id, key, title and names. On a match, keep its Verdict and add only what is new: a name, a Mention, an identifier. A matched Candidate with nothing new is left alone: nothing is recorded for it and no Edit is proposed. Reopen a Verdict only when a source read in this run shows the facts changed, and say so in the review.
2. **Otherwise classify** it, asking in this order and stopping at the first that applies:
   - Undertaken by another government: `other-entity`, naming it. When the Entity does a part of it itself (it pays a share, it approves, it grants the land), that part is its own Initiative, titled for what the Entity does.
   - A thing in place, not an effort: `not-an-initiative`. When no provision Candidate matches it, record it as an `unresolved` Candidate of kind `provision` for the Provisions inventory.
   - No end state: yearly upkeep, a programme that goes on adding with no final extent, a direction stated in a planning document: `not-an-initiative`. A round of such a programme promised with its own extent and end date is an Initiative.
   - One dated modification with no steps between deciding and doing (a fare rise, a ban from a date, the same service under a new operator): a planned Change, so `not-an-initiative`, with the Provision it changes in the reason.
   - A plan stating intended actions, a study with no commitment behind it, a dataset, a working group: `not-an-initiative`. Writing or revising a plan or a regulation is an effort, and is classified by the rules below.
   - A campaign or brand for an effort, or a lot, phase, site or contract of one: a name on that Candidate.
   - No act of the government found: `unresolved`, with the reason "no act found" and where you looked.
   - Everything else is an Initiative: `new`.
3. **Whole or part.** A part becomes its own Initiative only when the Entity promised it on its own: its own end date or its own cost in a source of the Entity (its own line in the programme of works does not suffice: lots have lines). A source that names two efforts in one wording ("Tranvie Adriano-Cascina Gobba e Testi-Niguarda") gives two Candidates when each has its own promise, one otherwise. When in doubt it stays a name, and the doubt goes to Review. Splitting later loses nothing.
4. **Name** a new Initiative by the title rules. Its key is the slug of the title and stays fixed from then on; a later title correction moves the old title into names. A key may equal a Provision's: the two kinds are told apart.
5. **Tagline and status.** One line in the Entity's language, and a status: `planned` (committed to, work not started), `in_progress`, `delivered` or `dropped`. A status comes from a page read in this run that says where the effort stands; a status worked out from dates alone, or recalled from memory, carries `TO VERIFY` in the reason. So does any other fact not read in this run, including which government undertakes the effort.
6. **What it bears on.** Write `touches: <provision key>` in the notes for each Provision the effort creates, changes or ends, one per line. Enrichment turns them into targets. Keep any `touches:` line a Lead already has.
7. **Open grouping.** Merge two wordings into one Candidate only when the sources leave no doubt they name the same Entity's effort toward the same end state; otherwise keep both and write `groupingOpen: true` in their notes. When the doubt is settled, remove the line.

Use `unresolved` when a fact is missing, and say which fact.

Then write what you decided:

- **Candidates**: `candidates record` each new or changed Candidate, with `"kind": "initiative"`, its Verdict and reason.
- **Edits**: `edits propose`, one per change to an Initiative row, each with a `class` (`identity` for all of these) and your `confidence`:

  | What was decided | Edit |
  |---|---|
  | An accepted Candidate with no `initiative_id` | `create` with its `candidate_id` |
  | A corrected title or tagline on a Candidate that has an `initiative_id` | `update` on that row, with `"target_table": "gov_initiatives"` and `sources` |
  | An Initiative that started, was delivered or was dropped in the real world | `status`, with `"target_table": "gov_initiatives"`; the Verdict stays |
  | Two Initiatives found to be one effort | `merge`, with `"target_table": "gov_initiatives"`, the row that goes into the row that stays; the Candidate that goes takes `not-an-initiative` with a reason naming the one that stays, and its title and names move onto that one |

  A `create` with a `candidate_id` goes to the right table by itself; every other Edit on an Initiative names `gov_initiatives`, or it is looked for among the Provisions.

  An `update` is refused without `sources`: for each field it writes, the URLs of the pages read in this run that show the value, or `"TO VERIFY"` for a value recalled from memory, which holds the Edit's `confidence` at 0.5 or less. A `create` needs none: its Candidate's Mentions say where it comes from.

  Edits are applied in the order they are proposed, so propose the Edit another depends on first. A Candidate that already has a create Edit waiting is refused a second one: leave it.

Done when every Candidate touched in this run has a Verdict with a reason, and every change to an Initiative row is a pending Edit.

### Review

Read `edits pending --run <run>` and show the user one table of what would change: the pending Edits, the Candidates whose Verdict is new or changed, and every case you were unsure of, each with its reason. Put the unsure ones first: every `unresolved`, every `groupingOpen`, every part kept as a name in doubt, and every Candidate rejected as a rolling programme or a planned Change, since those two rules are the ones most likely to be corrected. When nothing changed, say so and end the run there.

Wait for their answer. Their corrections are the source of new rules, so when one reveals a rule, propose the line for `GLOSSARY.md` or the schema comment. A correction goes back through Resolve: re-record the Candidate, reject the Edit it replaces (`edits reject`), propose the new one, and show the table again.

### Approve and apply

On the user's word, and only for the Edits they accepted: `edits approve` (naming them, or `--run` when they accepted all) with `--by <the user's name>`, `edits reject` the ones they refused, then `edits apply --run <run>`.

Then run `candidates check --entity <entity>`. Done when it prints no line about an initiative Candidate; fix what it lists by re-recording the Candidates it names. Lines about provision Candidates belong to the Provisions inventory: report them and leave them.

Removing an Initiative is a change of Verdict with a reason, and the Candidate stays: that is what keeps a later sweep from proposing it again. A rejected Candidate whose row should go and has no row to merge into has no Edit yet: tell the user at Review, and leave the row.

End by naming the request that describes what was accepted: `/gov-pipeline-enrich-initiatives <entity> missing`.

## Source table: Italian comune

This table has not been through a run yet. On the first sweep, check each row against what the comune publishes, correct it here, and say at Review what changed. For another country or Entity type, find the equivalent of each row first and add a table here.

| Kind of effort | Source | Where |
|---|---|---|
| Public works | Three-year programme of public works and its yearly list (art. 37 D.Lgs. 36/2023): every work of €150,000 or more, with its CUP, cost and year | Amministrazione Trasparente > Opere pubbliche. One line per lot: group lines into efforts |
| Tenders for services and concessions | Three-year programme of purchases of goods and services (same article) | Amministrazione Trasparente > Bandi di gara e contratti |
| Efforts and directions, mixed | DUP, strategic and operational sections | Amministrazione Trasparente > Bilanci. Read the mission of the policy area (Missione 10 is transport), then search the whole document by keyword. Much of it is directions with no end state |
| What a term set out to do | The mayor's programme for the term (linee programmatiche di mandato, art. 46 D.Lgs. 267/2000) | The council's acts at the start of each term. A promise here is not yet an act: it says what to look for |
| What a term delivered or dropped | End-of-term report (relazione di fine mandato, art. 4 D.Lgs. 149/2011) | Amministrazione Trasparente, under each past term |
| Acts | Resolutions of the council and of the executive (delibere di Consiglio e di Giunta) | The comune's register of acts, searched by the effort's name. The earliest one found is the act the Candidate stands on |
| Identifiers, costs, state of works | OpenCUP, by CUP or by the body in charge; OpenCoesione and Italia Domani for works with cohesion or recovery-plan money | `opencup.gov.it`, `opencoesione.gov.it`, `italiadomani.gov.it`. Store the CUP as `external_ids: { "cup": "…" }` |
| Works under way | Topic pages and pages on building sites; the site of the company that builds for the comune | `/argomenti` on the comune's site; the builder's list of projects |
| Sales, new stakes, reorganisations of owned companies | Yearly plan for the comune's holdings (art. 20 D.Lgs. 175/2016) | Amministrazione Trasparente > Enti controllati |
| Pilots, studies, projects with European money | The mobility or planning agency's list of projects | The agency's site. Most rows are studies: classify each |
| Groupings, history | Wikipedia (local language first) | The city's article for the policy area, and the article of each large work |
