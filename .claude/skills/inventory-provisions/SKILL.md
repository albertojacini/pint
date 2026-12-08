---
name: inventory-provisions
description: Inventory an Entity's Provisions - find everything a government has in place and resolve what counts as one Provision. Use to sweep an Entity or one policy area, to vet a single Provision the user wants added, or to review or remove existing ones.
argument-hint: <entity> [policy area | item to vet | "review"]
---

Build and maintain an Entity's **Inventory**: the file recording every thing considered as a Provision, with a Resolution and a reason each. The work is discovery and identity: find every item, and decide which wordings name the same thing. Dates, costs and long descriptions belong to a later skill.

## Where things are

- **Rules for what counts as one Provision**: `GLOSSARY.md`, the Provision entry and every bullet under "Flagged ambiguities". Read them at the start of each run; they change.
- **Rules for titles**: the comment on `title` in `gov_provisions`, `app/src/lib/db/schema/government.ts`.
- **The Inventory**: `tooling/scripts/seed/data/inventory/<entity-slug>.mjs`, one per Entity. Its header comment defines the fields. `comune-di-milano.mjs` is the worked example: copy its shape for a new Entity.
- **Provisions already seeded**: `tooling/scripts/seed/data/base/provisions-data.mjs`.

## Words

- **Mention**: one source naming something. Keep its exact wording and URL while you work; it is not stored.
- **Candidate**: the Mentions judged to be one thing. One entry in the Inventory.
- **Resolution**: the verdict on a Candidate (`new`, `same-as-existing`, `not-a-provision`, `other-entity`, `unresolved`), with a one-line reason.
- **names**: everything else a Candidate answers to, including the small things that are data about it ("ZTL Isola" on "Zone a traffico limitato"). Matching depends on them.
- **Lead**: an effort met along the way, parked in `initiativeLeads` for the Initiatives inventory.

## Three requests, one ending

Pick the start by what the user asked, then finish with **Resolve**, **Review** and **Write** below.

- **Sweep** an Entity or one policy area: steps 1 to 4.
- **Vet one item** the user names: step 1, then collect its Mentions from at least one source of the government itself, plus whatever the user linked.
- **Review existing entries**: step 1, then treat each entry in scope as a Candidate and re-apply the rules to it.

## Steps

### 1. Load

Read the rules, the Entity's Inventory and its seeded Provisions. Done when you hold every existing key with its title and names: that is the set you match against.

### 2. Sweep 1: each kind of Provision from its best source

Work through every row of the source table below. Collect Mentions without merging: the same thing under three wordings is three Mentions. Record each source in `sources` with how much of it you actually read. Done when every row has been read or is recorded as unavailable, with the reason.

Sweeps parallelise well: give a subagent the rows and ask for raw Mentions (wording, URL, in place or effort) with nothing merged.

### 3. Sweep 2: what sweep 1 misses

On the reference slice, sweep 1 alone found 80% of the Provisions. Run all four checks:

- **Other topics of the same site.** Items sit under school, welfare, local police, environment, civic participation. Read the service list of every topic for items of the policy area.
- **Second nouns in titles.** "Pass ZTL e corsie riservate" holds two instruments.
- **Names of small things.** Service pages name a few zones; the open data files name them all (23 limited-traffic zones against 2 on the reference slice). Open the data files themselves. Use a non-official list only for what they lack, and record its source as not official.
- **Each lead against the service pages.** An effort in one source can be in place in another.

### 4. The obvious assets

Sources list what is new or needs a permit, and stay silent on what everyone takes for granted. For a city, check each of: roads, pavements, road signage, traffic lights, street lighting, public transport stops, bridges and underpasses, public car parks. Things kept up together are one Provision: pavements and bridges are names on the road network. Done when each is an entry, a name on another Provision, or has a reason it is another Entity's.

### Resolve

Group the Mentions into Candidates, then for each one:

1. **Match** it against the Inventory by key, title, names and external ids. On a match, add any new name and source to the existing entry and keep its Resolution. Reopen a Resolution only when a source shows the facts changed, and say so in the review.
2. **Otherwise classify** it, asking in this order and stopping at the first that applies:
   - Governed by another government: `other-entity`. Private: `not-a-provision`. When two governments govern it, each has a Provision for its own part: record the other government's part as `other-entity`, citing the source of the rule that splits them.
   - An effort, a pilot, something announced: a Lead.
   - A plan stating intended actions, a campaign, a theme, a dataset: `not-a-provision`.
   - A permit that only makes sense inside another instrument, or a zone or parameter of one: a name on that Provision.
   - Applies the same instrument as an existing entry, for another vehicle, user or zone: a name on that entry (noleggio con conducente for cars and for coaches is one Provision).
   - Everything else is a Provision, however minor.

   Group Provisions under a parent that has nothing of its own only when a source lists them as one set.
3. **Big or small.** A small thing becomes its own Provision only with its own lifecycle and its own public debate, shown by a source outside the government's pages (press about that thing, its own Wikipedia article, a council vote on it alone). For a small thing with its own page and start date, search once for such a source. Without that evidence it stays a name. Promoting later loses nothing.
4. **Name** a new Provision by the title rules. Its key is the slug of the title and stays fixed from then on; a later title correction moves the old title into names. A seeded Provision's key is the slug of its seeded title. Seeded Provisions outside the swept policy area stay out of the run.
5. **Tagline and status.** One line in the Entity's language, and a status. Every fact in a tagline or reason comes from a page read in this run; anything recalled from memory, including which government governs a thing, carries `TO VERIFY` in the reason.
6. **Leads.** Merge two wordings into one Lead only when the sources leave no doubt they name the same effort; otherwise keep both with `groupingOpen: true`.

Use `unresolved` when a fact is missing, and say which fact.

### Review

Show the user one table of what would change: new entries, changed Resolutions, and every case you were unsure of, each with its reason. Put the unsure ones first. Wait for their answer; their corrections are the source of new rules, so when one reveals a rule, propose the line for `GLOSSARY.md` or the schema comment.

### Write

Edit the Inventory file, then run:

```bash
node .claude/skills/inventory-provisions/scripts/check-inventory.mjs tooling/scripts/seed/data/inventory/<entity-slug>.mjs
```

Done when it prints no problems. Leave committing to the user.

Removing a Provision is a change of Resolution with a reason, and the entry stays: that is what keeps a later sweep from proposing it again. A Provision that ended in the real world keeps its Resolution and takes status `ended`. All output is the Inventory file; the database is loaded from it by the seeder.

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
