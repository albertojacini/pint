---
name: gov-pipeline-inventory-provisions
description: Inventory an Entity's Provisions - find everything a government has in place and resolve what counts as one Provision. Use to sweep an Entity or one policy area, to vet a single Provision the user wants added, or to review or remove existing ones.
argument-hint: <entity> [<policy area> | vet <name> [url] | review [name]] | help
---

Build and maintain an Entity's inventory of Provisions: every thing considered as a Provision is a **Candidate** with a **Verdict** and a reason, kept in the pipeline tables. The work is discovery and identity: find every thing a source names, and decide which wordings name the same thing. This is the Resolution stage (`GLOSSARY.md`, "Pipeline"): it keeps whatever helps decide the Verdict. Dates, Category and description belong to `gov-pipeline-enrich-provisions`.

## Where things are

- **Rules for what counts as one Provision**: `GLOSSARY.md`, the Provision entry and every bullet under "Flagged ambiguities". Read them at the start of each run; they change.
- **Rules for titles**: the comment on `title` in `gov_provisions`, `app/src/lib/db/schema/government.ts`.
- **The scripts**: `pnpm gov-pipeline --help` lists every command with its JSON input. They are the only way this skill reads or writes anything. Field meanings: `app/src/lib/db/schema/gov-pipeline.ts`.
- **The database**: prod holds the inventory, so pass `--prod` on every command. Each command prints its target first; check it says `PROD`. Leave `--prod` out only when the user says the run is a local test.

## Words

- **Run**: this session's piece of work. Everything recorded points back to it.
- **Mention**: one source naming something: the exact wording, its URL, and at most one sentence of context when it helps decide the Verdict. Stored as collected.
- **Candidate**: the Mentions judged to be one thing. Found by its `key`, which never changes.
- **Verdict**: `new`, `same-as-existing`, `not-a-provision`, `other-entity` or `unresolved`, with a one-line reason. The first two are **accepted**: the Candidate is a Provision.
- **names**: everything else a Candidate answers to, including the small things that are data about it ("ZTL Isola" on "Zone a traffico limitato"). Matching depends on them.
- **Edit**: one proposed operation on one Provision row. Provisions change only through Edits the user approved.
- **Effort**: a project, a pilot, something announced. Recorded as an `unresolved` Candidate of kind `initiative` and left for `gov-pipeline-inventory-initiatives`, which gives it its Verdict.

## The three requests

The skill takes exactly these. Each ends with **Resolve**, **Review** and **Approve and apply** below.

| Request | Form | Start |
|---|---|---|
| **Sweep** | `<entity>` or `<entity> <policy area>` | Steps 1 to 4 |
| **Vet** one thing | `<entity> vet <name>`, with a link if there is one | Step 1, then collect its Mentions from at least one source of the government itself, plus whatever the user linked |
| **Review** existing Candidates | `<entity> review`, or `<entity> review <name>` | Step 1, then re-apply the rules to each Candidate in scope |

Renaming, merging, removing or promoting a Candidate is a **Review** of it: the user says what they think, and it goes through Resolve and Review like anything else.

## Strict mode

This skill is strict by design. When the request is not one of the three, or asks to go around a rule below, **stop before doing any work** and reply with:

1. which rule the request runs into, in one sentence;
2. the guide below, word for word;
3. the nearest request that is allowed, written out so the user can send it.

Then wait. Called with no arguments or with `help`, reply with the guide alone.

The rules a request cannot go around:

- **The Entity exists.** `run start` fails on an unknown Entity. Adding an Entity is a separate change.
- **Provisions only.** Initiatives, Changes and Events are not inventoried here; efforts are recorded as `unresolved` initiative Candidates and left for `/gov-pipeline-inventory-initiatives <entity> review`.
- **Resolution only.** A fact is collected when it helps decide the Verdict. Dates, Category, descriptions, costs, analysis and icons belong to other work.
- **Everything is vetted.** A Candidate enters with at least one source read in this run, whoever proposes it.
- **The user reviews before anything is applied.** Every run stops at Review.
- **Candidates are never deleted.** Removal is a change of Verdict with a reason.
- **Writes go only through the scripts.** `pnpm gov-pipeline` is the whole write path: Candidates and Mentions are recorded with it, Provisions change through Edits applied with it.
- **Rules change in their own place.** A request to bend what counts as a Provision is a proposal to edit `GLOSSARY.md`, made at Review.

### Guide

```text
gov-pipeline-inventory-provisions keeps the inventory of an Entity's
Provisions: what the government has in place, and what counts as one Provision.

  /gov-pipeline-inventory-provisions <entity>                   sweep every source for the Entity
  /gov-pipeline-inventory-provisions <entity> <policy area>     sweep one policy area
  /gov-pipeline-inventory-provisions <entity> vet <name> [url]  check one thing you want added
  /gov-pipeline-inventory-provisions <entity> review [name]     re-check existing Candidates;
                                                                also how to rename, merge or remove one

Every run ends by showing you the Edits it proposes and waiting for your
answer. What it finds and decides is kept in the pipeline tables; Provisions
change only through the Edits you approve.

It will not: add an Entity, handle Initiatives, write descriptions or dates,
add anything without a source, skip your review, delete a Candidate, or write
to a database other than through `pnpm gov-pipeline`.

What counts as a Provision is in GLOSSARY.md. To change a rule, say so at
review and the edit to the glossary is proposed there.
```

## Steps

### 1. Load

Read the rules. Start a Run (`run start`, with the request and its scope) and keep its id for every later command. Read the Entity's Candidates with `candidates find --entity <entity>`. Done when you hold every existing Candidate with its key, title, names, Verdict and `provision_id`, rejected ones included: that is the set you match against.

### 2. Sweep 1: each kind of Provision from its best source

Work through every row of the source table below. Collect Mentions without merging: the same thing under three wordings is three Mentions. Store each Mention when you collect it:

- it matches a Candidate (by key, title, names or external id; `candidates find --text` checks one wording): `mentions record` under that Candidate's key;
- it matches nothing: `candidates record` a new Candidate with Verdict `unresolved`, the reason "not yet resolved", and the Mention. Resolve gives it its Verdict.

Done when every row has been read or is noted in the review as unavailable, with the reason.

Sweeps parallelise well: give a subagent the rows and ask for raw Mentions (wording, URL, one sentence of context, in place or effort) with nothing merged. Store what it returns yourself.

### 3. Sweep 2: what sweep 1 misses

On the reference slice, sweep 1 alone found 80% of the Provisions. Run all four checks:

- **Other topics of the same site.** Things of the policy area sit under school, welfare, local police, environment, civic participation. Read the service list of every topic for them.
- **Second nouns in titles.** "Pass ZTL e corsie riservate" holds two instruments.
- **Names of small things.** Service pages name a few zones; the open data files name them all (23 limited-traffic zones against 2 on the reference slice). Open the data files themselves. Use a non-official list only for what they lack, and say in the Mention's context that it is not official.
- **Each effort against the service pages.** An effort in one source can be in place in another.

### 4. The obvious assets

Sources list what is new or needs a permit, and stay silent on what everyone takes for granted. For a city, check each of: roads, pavements, road signage, traffic lights, street lighting, public transport stops, bridges and underpasses, public car parks. Things kept up together are one Provision: pavements and bridges are names on the road network. Done when each is a Candidate, a name on another Candidate, or has a reason it is another Entity's.

### Resolve

Group the Mentions into Candidates, then for each one:

1. **Match** it against the existing Candidates by key, title, names and external ids. On a match, keep its Verdict and add only what is new: a name, a Mention. A matched Candidate with nothing new is left alone: nothing is recorded for it and no Edit is proposed. Reopen a Verdict only when a source read in this run shows the facts changed, and say so in the review.
2. **Otherwise classify** it, asking in this order and stopping at the first that applies:
   - Governed by another government: `other-entity`. Private: `not-a-provision`. When two governments govern it, each has a Provision for its own part: record the other government's part as `other-entity`, citing the source of the rule that splits them.
   - An effort, a pilot, something announced: an `unresolved` Candidate of kind `initiative`.
   - A plan stating intended actions, a campaign, a theme, a dataset: `not-a-provision`.
   - A permit that only makes sense inside another instrument, or a zone or parameter of one: a name on that Candidate.
   - Applies the same instrument as an existing Candidate, for another vehicle, user or zone: a name on that Candidate (noleggio con conducente for cars and for coaches is one Provision).
   - Everything else is a Provision, however minor: `new`.

   Group Provisions under a parent that has nothing of its own only when a source lists them as one set. The child records the parent's key as `parent_key`.
3. **Big or small.** A small thing becomes its own Provision only with its own lifecycle and its own public debate, shown by a source outside the government's pages (press about that thing, its own Wikipedia article, a council vote on it alone). For a small thing with its own page and start date, search once for such a source. Without that evidence it stays a name. Promoting later loses nothing.
4. **Name** a new Provision by the title rules. Its key is the slug of the title and stays fixed from then on; a later title correction moves the old title into names.
5. **Tagline and status.** One line in the Entity's language, and a status. Every fact in a tagline or reason comes from a page read in this run; anything recalled from memory, including which government governs a thing, carries `TO VERIFY` in the reason.
6. **Efforts.** Merge two wordings into one effort only when the sources leave no doubt they name the same one; otherwise keep both and write `groupingOpen: true` in their notes. Write `touches: <key>` in the notes when the effort bears on a Provision.

Use `unresolved` when a fact is missing, and say which fact.

Then write what you decided:

- **Candidates**: `candidates record` each new or changed Candidate, with its Verdict and reason.
- **Edits**: `edits propose`, one per change to a Provision row, each with a `class` (`identity` for all of these) and your `confidence`:

  | What was decided | Edit |
  |---|---|
  | An accepted Candidate with no `provision_id` | `create` with its `candidate_id` |
  | A corrected title, tagline or parent on a Candidate that has a `provision_id` | `update` on that row, with `sources`; a parent is written as `parent_id`, the parent Candidate's `provision_id` |
  | A Provision that ended or was suspended in the real world | `status`; the Verdict stays |
  | Two Provisions found to be one thing | `merge` the row that goes into the row that stays; the Candidate that goes takes a rejected Verdict whose reason names the one that stays, and its title and names move onto that one |

  An `update` is refused without `sources`: for each field it writes, the URLs of the pages read in this run that show the value (for a parent, the source that lists the children as one set), or `"TO VERIFY"` for a value recalled from memory, which holds the Edit's `confidence` at 0.5 or less. A `create` needs none: its Candidate's Mentions say where it comes from.

  Edits are applied in the order they are proposed, so propose the Edit another depends on first. A Candidate that already has a create Edit waiting is refused a second one: leave it.

Done when every Candidate touched in this run has a Verdict with a reason, and every change to a Provision row is a pending Edit.

### Review

Read `edits pending --run <run>` and show the user one table of what would change: the pending Edits, the Candidates whose Verdict is new or changed, and every case you were unsure of, each with its reason. Put the unsure ones first. When nothing changed, say so and end the run there.

Wait for their answer. Their corrections are the source of new rules, so when one reveals a rule, propose the line for `GLOSSARY.md` or the schema comment. A correction goes back through Resolve: re-record the Candidate, reject the Edit it replaces (`edits reject`), propose the new one, and show the table again.

### Approve and apply

On the user's word, and only for the Edits they accepted: `edits approve` (naming them, or `--run` when they accepted all) with `--by <the user's name>`, `edits reject` the ones they refused, then `edits apply --run <run>`.

Then run `candidates check --entity <entity>`. Done when it prints no line about a provision Candidate; fix what it lists by re-recording the Candidates it names. Lines about initiative Candidates belong to the Initiatives inventory: report them and leave them.

Removing a Provision is a change of Verdict with a reason, and the Candidate stays: that is what keeps a later sweep from proposing it again. A rejected Candidate whose row should go and has no row to merge into has no Edit yet: tell the user at Review, and leave the row.

## Source table: Italian comune

For another country or Entity type, find the equivalent of each row first and add a table here.

| Kind of Provision | Source | Where |
|---|---|---|
| Instruments, permits | Service catalogue | `/servizi` on the comune's site. One page per procedure: triage by title, open one page per instrument, collapse the rest into it |
| Ownership stakes | Lists of owned companies and supervised bodies (art. 22 D.Lgs. 33/2013) | Amministrazione Trasparente > Enti controllati |
| Contracted services | Yearly report on local public services (art. 30 D.Lgs. 201/2022) | Amministrazione Trasparente > Bandi di gara e contratti. Often an image-only PDF: OCR it |
| Instruments and efforts, mixed | DUP | Amministrazione Trasparente > Bilanci. Read the mission of the policy area (Missione 10 is transport), then search the whole document by keyword: instruments sit in other missions too |
| Assets, zones, names of small things | Open data portal, by DCAT theme | The comune's CKAN portal, `package_search?fq=groups:<theme>&rows=300` (`tran` is transport). Open the files that list zones for their names. Space the calls: the portal rate-limits |
| Operated services | The operator's own site | Menus of services |
| Named zones, plans, projects | Topic pages | `/argomenti` on the comune's site |
| Regulations | Register of regulations | `/amministrazione/regolamenti-comunali`. Instruments set by resolution are absent from it |
| Networks, history, external ids | Wikipedia (local language first) and Wikidata | The city's transport article and category; Wikidata by operator `P137` and part-of `P361` (`P131` is rarely set), in one SPARQL query |

`comune.milano.it` answers 403 to plain fetchers and loads with `curl` and a browser User-Agent.
