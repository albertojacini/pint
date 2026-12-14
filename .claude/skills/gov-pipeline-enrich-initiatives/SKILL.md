---
name: gov-pipeline-enrich-initiatives
description: Enrich accepted Initiatives - research the Administration that launched them, their start, target and end dates, planned and actual cost, description and the Provisions they target, for Initiatives whose identity is already approved, and propose them as Edits. Use for one Initiative by key, or for every Initiative of an Entity or policy area that lacks a field.
argument-hint: <entity> <key> | <entity> missing [<policy area>] | help
---

Describe Initiatives that are already accepted: the Enrichment stage (`GLOSSARY.md`, "Pipeline"). Each field is read from a page, proposed with the URLs it was read at as part of one `update` **Edit** per Initiative, plus one `create` Edit per Provision it targets, reviewed by the user, then applied. What counts as one Initiative was decided before this skill starts and is never decided here.

## Where things are

- **The scripts**: `pnpm gov-pipeline --help` gives every command and its JSON input. They are the only way this skill reads or writes the database.
- **The fields**, and the rule for each: the comment above `gov_initiatives` (the Administration) and the comments on `started_on` / `target_on` / `ended_on`, on the costs and on `description` in it, then the comment on `gov_initiative_provisions` (targets and their effect), all in `app/src/lib/db/schema/government.ts`. Read them at the start of each run; they change.
- **What an Initiative is judged on**: `GLOSSARY.md`, the Initiative entry. Late and over budget are computed from the fields below (`app/src/lib/domain/initiative-delivery.ts`); they are never written.
- **Where to look for a kind of fact**: the source table at the end of `.claude/skills/gov-pipeline-inventory-initiatives/SKILL.md`. How to fetch a government's pages: the note under the source table of `.claude/skills/gov-pipeline-inventory-provisions/SKILL.md`.
- **Target database**: production holds the real Initiatives; local holds fixtures. Add `--prod` to every command unless the user said local. Each command prints its target first.

## Words

- **Edit**, **Run**, **Candidate**, **Mention**: `GLOSSARY.md`, "Pipeline".
- **Accepted**: an Initiative that `initiatives find` returns. A Candidate with an accepted Verdict points at it.
- **Lacking**: a field that is empty, that no pending or approved Edit sets, and that no earlier Edit left empty with a reason. `initiatives find` computes it, and returns those reasons as `left_empty`.
- **Sourced**: a value read on a page fetched in this run, with that page's URL. Anything else is `TO VERIFY`.
- **Launch**: the first act by which the Entity committed to the effort. Its date decides the Administration.
- **Target**: a Provision the Initiative creates, changes or ends: one row of `gov_initiative_provisions`. `targets` names them all as one field.

## The two requests

| Request | Form | Fields in scope |
|---|---|---|
| **One** Initiative | `<entity> <key>` | All of them. Propose a field that is empty, or whose stored value a page read in this run contradicts |
| **Missing** fields | `<entity> missing`, or `<entity> missing <policy area>` | For each Initiative listed, the fields it lacks |

## Strict mode

This skill is strict by design. When the request is not one of the two, or asks to go around a rule below, **stop before doing any work** and reply with:

1. which rule the request runs into, in one sentence;
2. the guide below, word for word;
3. the nearest request that is allowed, written out so the user can send it.

Then wait. Called with no arguments or with `help`, reply with the guide alone.

The rules a request cannot go around:

- **Accepted Initiatives only.** An effort `initiatives find` does not return goes to `/gov-pipeline-inventory-initiatives <entity> vet <name>` first.
- **Identity belongs to the inventory.** Title, tagline, status, merging, splitting, and any doubt about whether something is one Initiative go to `/gov-pipeline-inventory-initiatives <entity> review <name>`.
- **These fields only.** The Administration, the three dates, the two costs with their currency, the description, the targets. Changes, Events, Documents, a verdict on delivery and icons belong to other work.
- **Promises are never overwritten.** `target_on` and `planned_cost` hold what was promised at launch. A later date or figure is a Change, which this skill does not write: name it at Review.
- **A target is an accepted Provision.** A thing `provisions find` does not return, for the Entity that governs it, goes to `/gov-pipeline-inventory-provisions <entity> vet <name>` first.
- **Every fact is sourced.** The scripts refuse an Edit that lacks a source for a field it writes. A value recalled from memory, or stated by the user without a page, is `TO VERIFY`, and the scripts hold that Edit's confidence at 0.5 or less.
- **The user reviews before anything is applied.** Every run stops at Review.
- **The scripts are the only write path.** One `update` Edit per Initiative, holding only the fields it sets, and one `create` Edit per target.

### Guide

```text
gov-pipeline-enrich-initiatives describes Initiatives that are already
accepted: the Administration that launched each, when it started, the end date
and cost promised at launch, when it ended and what it cost, a description,
and the Provisions it creates, changes or ends. Each is read from a page.

  /gov-pipeline-enrich-initiatives <entity> <key>                    enrich one Initiative
  /gov-pipeline-enrich-initiatives <entity> missing                  every Initiative lacking a field
  /gov-pipeline-enrich-initiatives <entity> missing <policy area>    the same, in one policy area

Every run ends by showing you the pending Edits, least confident first, with
the URLs behind each value, and waits for your answer. What you approve is
applied; the applied Edit stays as the record of where each fact came from.

It will not: enrich an Initiative that is not accepted, change a title,
tagline or status, merge or split Initiatives, overwrite a promised date or
cost with a later one, target a Provision that is not accepted, write Changes,
Events or Documents, say whether an Initiative is late or over budget, state a
fact without a page, or apply anything you have not approved.

A doubt about what counts as one Initiative goes to
/gov-pipeline-inventory-initiatives <entity> review <name>.
```

## Steps

### 1. Load

Read the field rules, then list the Initiatives in scope and the Entity's Administrations:

```bash
pnpm gov-pipeline initiatives find --entity <entity> --key <key>                              # One
pnpm gov-pipeline initiatives find --entity <entity> --lacking any [--category <policy area>]  # Missing
pnpm gov-pipeline administrations find --entity <entity>
```

Resolve a policy area to a Category with `categories find --text <words>` and pass its path. An Initiative has no Category of its own: `--category` returns the ones targeting a Provision under it, and the ones with no target yet, since nothing stored says where those belong. Keep the ones whose title, tagline and `touches:` notes place them in the policy area, and name the ones left out at Review.

Start the Run, with the request as its scope:

```bash
pnpm gov-pipeline run start --entity <entity> --request enrich --scope "initiatives: <key | missing | missing <policy area>>"
```

Done when you hold the Run's id, the Administrations with their terms and, for every Initiative in scope, its id, the fields in scope, its `targets` and its Candidates with their notes and Mentions.

### 2. Research

For each Initiative, read pages until every field in scope is **settled**: a sourced value, a `TO VERIFY` value, or a reason it stays empty. A field stays empty when the pages of all three steps below give no value, or when there is none to give (no end date was ever promised, the Entity pays nothing, the effort leaves no Provision behind); the reason is one sentence saying which, and naming what was not read.

Read in this order, stopping when the fields are settled:

1. the URLs of the Mentions `initiatives find` returned: they are pages already known to name this effort. Many are a whole planning document: find the passage or the effort's own page from them;
2. the government's acts on it, from the earliest to the latest, and its lines in the programme of works year by year;
3. the registry its identifier leads to (`external_ids`), the site of whoever carries it out, then Wikipedia in the Entity's language, then the press.

How far to go:

- **The launch is the earliest act, so look backwards.** An act usually cites the ones before it ("vista la deliberazione…"): follow the citations until one cites none on this effort. Stop at the earliest act you can read, and say at Review when it cites an earlier one you could not.
- **A date or figure found only on a secondary source** (Wikipedia, the press): look once for the act or a page of the government that states it. Without one, keep the value and hold the Edit's confidence at 0.7.
- **The effort's own page, once found**, is recorded as a Mention of its Candidate (`mentions record`, with `"kind": "initiative"` and this Run), so the next run starts from it.

Keep, for each field, the value and the URL of every page where you read it: the page itself, never the site's root. The fields:

- **`administration_id`**: find the date of the launch, then `pnpm gov-pipeline administrations find --entity <entity> --on <that date>` gives the Administration in office that day. Its source is the page of the launching act. When the command returns nothing, the launch predates the Administrations Pint tracks: the field stays empty with that reason and the date. The announcement, the campaign promise and the day works began do not decide it.
- **`started_on`**: the first day of works on site or, for an effort with no works, the day its procedure opened (the call for tenders published, the drafting commissioned). On an Initiative whose status is `planned` it stays empty and is not in scope.
- **`target_on`**: the end date promised at launch: the earliest end date a source of the Entity gives, read from the oldest source that gives one, not from today's page. Say at Review when later sources give a later date: that is a Change, and evidence of delay.
- **`ended_on`**: the day the end state was reached (opened to the public, in force, signed) or the day of the act that dropped it. In scope only on a `delivered` or `dropped` Initiative.
- **`planned_cost`, `actual_cost`, `currency`**: the Entity's own share, in whole units. `planned_cost` is the first figure approved, read from the oldest source that gives one. `actual_cost` is the final figure, or spending to date on an open Initiative, with the date it refers to named at Review. Sources mostly give the total across every funder: write a cost only when a page gives the Entity's share or lets you work it out from the shares of the others, say at Review which figures are worked out, and hold that Edit's confidence at 0.7. An Edit that writes a cost writes `currency` with it, with the same source. When the Entity pays nothing, both costs stay empty with that reason.
- **`description`**: written to the rule on the column, in the Entity's language, in one paragraph of at most 1000 characters with the markup. Every statement in it comes from a page in its sources, and says what the page says. Give the date a figure or a state of works refers to. It describes the effort; what the finished thing is belongs to the Provision's description.
- **`targets`**: each Provision the effort creates, changes or ends. Start from the `touches:` lines in the Candidate's notes, then from what the pages name. Find each with `pnpm gov-pipeline provisions find --entity <the governing Entity> --key <key>`: the governing Entity is this one or another (an Initiative can target a Provision of another Entity). The effect is `creates` when the Provision does not exist without the effort, `ends` when the effort removes it, `changes` otherwise; an extension of a line changes the line. The source is the page that shows the effort bears on that thing. A Provision already in `targets` is left alone. When the effort leaves nothing the Entity has in place (a stadium the clubs will own), `targets` stays empty with that reason.

When a source gives only a year or a month for a date, take its last day for `target_on` and its first day for the others, and say so at Review.

A fact that contradicts the stored status (an end date on an Initiative still `in_progress`, works begun on a `planned` one) is a doubt about status: leave that field out and carry the doubt to Review. Do the same with any other doubt about identity met on the way (two efforts under one title, another government undertaking it, a part that turns out to have its own promise).

A batch fans out: one subagent per Initiative. Give it the Initiative's row from `initiatives find`, the Administrations with their terms, the field rules above and the fields in scope; ask for, per field, the value, the URLs read and one line on anything unsure, the date and URL of the launching act, the Provisions the pages name, any doubt about identity, and the URL of the effort's own page. Subagents write nothing: the Edits are proposed from this session.

### 3. Propose

One `update` Edit per Initiative that has a field settled, and one `create` Edit per new target, all in one call:

```bash
pnpm gov-pipeline edits propose --run <run> --json '[{
  "operation": "update", "target_table": "gov_initiatives", "target_id": "<initiative id>",
  "class": "enrichment", "confidence": 0.8,
  "payload": { "administration_id": "<administration id>", "started_on": "2023-05-02", "target_on": "2028-12-31",
               "planned_cost": 140000000, "currency": "EUR", "description": "…" },
  "sources": { "administration_id": ["https://…"], "started_on": ["https://…"], "target_on": ["https://…"],
               "planned_cost": ["https://…"], "currency": ["https://…"], "description": ["https://…", "https://…"] },
  "left_empty": { "actual_cost": "Nessuna pagina letta indica la spesa a oggi." }
}, {
  "operation": "create", "target_table": "gov_initiative_provisions", "class": "target", "confidence": 0.9,
  "payload": { "initiative_id": "<initiative id>", "provision_id": "<provision id>", "effect": "changes" },
  "sources": { "initiative_id": ["https://…"], "provision_id": ["https://…"], "effect": ["https://…"] }
}]'
```

- Every Edit names its `target_table`: without it the row is looked for among the Provisions.
- `payload` holds only the fields being set; `sources` has an entry for each of them: the URLs read, or `"TO VERIFY"`. On a target, the three entries are the page that shows the effort bears on the Provision.
- `left_empty` holds the fields in scope that stay empty, each with its reason, `targets` included. A later `missing` run no longer lists them; a `<key>` run researches them again.
- `confidence` is that of the least sure field: 0.9 and up when an act or a page of the government states every value outright; around 0.7 when a value is worked out from a page or rests on a secondary source alone; 0.5 or less when sources disagree or a field is `TO VERIFY`.
- A wrong effect on a target already stored is corrected with an `update` on that `gov_initiative_provisions` row (its id is in `targets`). A target that should not be there has no Edit yet: name it at Review and leave it.

Done when `pnpm gov-pipeline edits pending --run <run>` returns one `update` for each of those Initiatives and one `create` for each new target.

### Review

Show the user the output of `edits pending --run <run>` as one table, in the order it comes (least confident first): Initiative, field, current value, proposed value, URLs, confidence. Show an Administration by its name with the date of the launching act, a target as the Provision's title with its effect, and mark every `TO VERIFY`. Under the table list:

- each field an Edit leaves empty (`left_empty`), with the Initiative and the reason: approving the Edit records it;
- each later end date or cost met and not written, with its source: a Change for other work;
- each thing an effort bears on that is not an accepted Provision, with the `/gov-pipeline-inventory-provisions <entity> vet <name>` request that would settle it;
- each doubt about identity or status, with the `/gov-pipeline-inventory-initiatives <entity> review <name>` request that would settle it.

Then wait for the user's answer.

### Apply

Carry out the answer, Edit by Edit:

- approved as shown: `edits approve <edit id>...`;
- refused: `edits reject <edit id>...`;
- corrected: reject it and propose a new Edit with the correction, sourced from a page the user gave and you read, or `TO VERIFY`; then approve the new one.

Then `pnpm gov-pipeline edits apply --run <run>`. Applying always takes a scope: this Run, never everything approved.

Done when `edits pending --run <run>` returns nothing and `initiatives find` shows the approved values and targets on each Initiative.
