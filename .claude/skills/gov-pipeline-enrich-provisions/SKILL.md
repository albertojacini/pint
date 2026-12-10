---
name: gov-pipeline-enrich-provisions
description: Enrich accepted Provisions - research the start and end dates, Category and description of Provisions whose identity is already approved, and propose them as Edits. Use for one Provision by key, or for every Provision of an Entity or policy area that lacks a field.
argument-hint: <entity> <key> | <entity> missing [<policy area>] | help
---

Describe Provisions that are already accepted: the Enrichment stage (`GLOSSARY.md`, "Pipeline"). Each field is read from a page, proposed as part of one `update` **Edit** per Provision with the URLs it was read at, reviewed by the user, then applied. What counts as one Provision was decided before this skill starts and is never decided here.

## Where things are

- **The scripts**: `pnpm gov-pipeline --help` gives every command and its JSON input. They are the only way this skill reads or writes the database.
- **The four fields**, and the rule for each: the comments on `starts_on` / `ends_on`, `category_id` and `description` in `gov_provisions`, `app/src/lib/db/schema/government.ts`. Read them at the start of each run; they change.
- **What a Provision's dates mean**: `GLOSSARY.md`, the Provision entry.
- **Where to look for a kind of fact, and how to fetch the pages**: the source table at the end of `.claude/skills/gov-pipeline-inventory-provisions/SKILL.md`.
- **Target database**: production holds the real Provisions; local holds fixtures. Add `--prod` to every command unless the user said local. Each command prints its target first.

## Words

- **Edit**, **Run**, **Candidate**, **Mention**: `GLOSSARY.md`, "Pipeline".
- **Accepted**: a Provision that `provisions find` returns. A Candidate with an accepted Verdict points at it.
- **Lacking**: a field that is empty and that no pending or approved Edit sets. `provisions find` computes it.
- **Sourced**: a value read on a page fetched in this run, with that page's URL. Anything else is `TO VERIFY`.

## The two requests

| Request | Form | Fields in scope |
|---|---|---|
| **One** Provision | `<entity> <key>` | All four. Propose a field that is empty, or whose stored value a page read in this run contradicts |
| **Missing** fields | `<entity> missing`, or `<entity> missing <policy area>` | For each Provision listed, the fields it lacks |

## Strict mode

This skill is strict by design. When the request is not one of the two, or asks to go around a rule below, **stop before doing any work** and reply with:

1. which rule the request runs into, in one sentence;
2. the guide below, word for word;
3. the nearest request that is allowed, written out so the user can send it.

Then wait. Called with no arguments or with `help`, reply with the guide alone.

The rules a request cannot go around:

- **Accepted Provisions only.** A thing `provisions find` does not return goes to `/gov-pipeline-inventory-provisions <entity> vet <name>` first.
- **Identity belongs to the inventory.** Title, tagline, status, merging, splitting, and any doubt about whether something is one Provision go to `/gov-pipeline-inventory-provisions <entity> review <name>`.
- **Four fields.** Start date, end date, Category, description. Changes, Events, Documents, Artifacts, analysis and icons belong to other work.
- **Every fact is sourced.** The scripts refuse an `update` Edit that lacks a source for a field it writes. A value recalled from memory, or stated by the user without a page, is `TO VERIFY`, and the scripts hold that Edit's confidence at 0.5 or less.
- **The Category comes from the existing tree.** A new Category is a separate change to the tree.
- **The user reviews before anything is applied.** Every run stops at Review.
- **The scripts are the only write path.** One `update` Edit per Provision, holding only the fields it sets.

### Guide

```text
gov-pipeline-enrich-provisions describes Provisions that are already accepted:
start date, end date, Category and a description, each read from a page.

  /gov-pipeline-enrich-provisions <entity> <key>                    enrich one Provision
  /gov-pipeline-enrich-provisions <entity> missing                  every Provision lacking a field
  /gov-pipeline-enrich-provisions <entity> missing <policy area>    the same, in one policy area

Every run ends by showing you the pending Edits, least confident first, with
the URLs behind each value, and waits for your answer. What you approve is
applied; the applied Edit stays as the record of where each fact came from.

It will not: enrich a Provision that is not accepted, change a title, tagline
or status, merge or split Provisions, write Changes, Events, Documents or
Artifacts, invent a Category, state a fact without a page, or apply anything
you have not approved.

A doubt about what counts as one Provision goes to
/gov-pipeline-inventory-provisions <entity> review <name>.
```

## Steps

### 1. Load

Read the field rules, then list the Provisions in scope:

```bash
pnpm gov-pipeline provisions find --entity <entity> --key <key>                              # One
pnpm gov-pipeline provisions find --entity <entity> --lacking any [--category <policy area>]  # Missing
```

Resolve a policy area to a Category with `categories find --text <words>` and pass its path. With `--category`, Provisions that have no Category yet come back too, since nothing stored says where they belong: keep the ones whose title and tagline place them in the policy area, and name the ones left out at Review.

Start the Run, with the request as its scope:

```bash
pnpm gov-pipeline run start --entity <entity> --request enrich --scope "<key | missing | missing <policy area>>"
```

Done when you hold the Run's id and, for every Provision in scope, its id, the fields in scope and its Candidates' Mentions.

### 2. Research

For each Provision, read pages until every field in scope is **settled**: a sourced value, a `TO VERIFY` value, or a reason it stays empty.

Read in this order, stopping when the fields are settled:

1. the URLs of the Mentions `provisions find` returned: they are pages already known to name this thing;
2. the government's own pages for it, and the act that set it up;
3. the operator's site, then Wikipedia in the Entity's language, then the press.

Keep, for each field, the value and the URL of every page where you read it. The fields:

- **`starts_on`, `ends_on`**: the period citizens live with the Provision. The start is the day it came into force or opened to the public; the day it was approved, funded or announced, and the years of works, belong to an Initiative. An end is the day it stopped being in place, or a set end already fixed (the last day of a hosted happening). An open side stays empty: that is a fact, with the reason "no bound". When a source gives only a year or a month, take its first day and say so at Review.
- **`category_id`**: the deepest Category that holds all of the Provision, chosen from `pnpm gov-pipeline categories find --entity <entity>`. Its source is the page that shows what the thing is. When no Category fits, take the nearest ancestor that does and say at Review which Category is missing.
- **`description`**: written to the rule on the column, in the Entity's language. Every statement in it comes from a page in its sources.

A date that contradicts the stored status (an end in the past on an active Provision, a start in the past on a planned one) is a doubt about status: leave that date out and carry the doubt to Review. Do the same with any other doubt about identity met on the way (two things under one title, another government governing it).

A batch fans out: one subagent per Provision. Give it the Provision's row from `provisions find`, the Category list, the field rules above and the fields in scope; ask for, per field, the value, the URLs read and one line on anything unsure, plus any doubt about identity. Subagents write nothing: the Edits are proposed from this session.

### 3. Propose

One `update` Edit per Provision that has a value to set, all in one call:

```bash
pnpm gov-pipeline edits propose --run <run> --json '[{
  "operation": "update", "target_id": "<provision id>", "class": "enrichment", "confidence": 0.8,
  "payload": { "starts_on": "2012-01-16", "category_id": "<category id>", "description": "…" },
  "sources": { "starts_on": ["https://…"], "category_id": ["https://…"], "description": ["https://…", "https://…"] }
}]'
```

- `payload` holds only the fields being set; `sources` has an entry for each of them: the URLs read, or `"TO VERIFY"`.
- `confidence` is that of the least sure field: 0.9 and up when the government's own page states every value outright; around 0.7 when a value is worked out from a page or rests on a secondary source alone; 0.5 or less when sources disagree or a field is `TO VERIFY`.

Done when `pnpm gov-pipeline edits pending --run <run>` returns one Edit for each of those Provisions.

### Review

Show the user the output of `edits pending --run <run>` as one table, in the order it comes (least confident first): Provision, field, current value, proposed value, URLs, confidence. Show a Category as its path and mark every `TO VERIFY`. Under the table list:

- each Provision in scope with a field left empty, and the reason;
- each doubt about identity, with the `/gov-pipeline-inventory-provisions <entity> review <name>` request that would settle it.

Then wait for the user's answer.

### Apply

Carry out the answer, Edit by Edit:

- approved as shown: `edits approve <edit id>...`;
- refused: `edits reject <edit id>...`;
- corrected: reject it and propose a new Edit with the correction, sourced from a page the user gave and you read, or `TO VERIFY`; then approve the new one.

Then `pnpm gov-pipeline edits apply --run <run>`. Applying always takes a scope: this Run, never everything approved.

Done when `edits pending --run <run>` returns nothing and `provisions find` shows the approved values on each Provision.
