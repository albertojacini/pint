---
name: enrichment-pass
description: Describe an Entity's accepted Provisions and Initiatives - one Pass of Enrichment over an Entity and a root Category (or all 14 in turn), from its Gaps to the approval table. It fills status, dates, tagline and description of Provisions and Initiatives, an Initiative's first-named day (and so its Administration), costs and targets, the Figures, the Changes and the Artifacts of the most relevant ones, Provision icons, and the relevance of both. Use when the user asks to enrich or describe an Entity, a policy area or a subject, to give Provisions their icons, or to resume an interrupted Pass.
argument-hint: <entity> [<root category or subject>] | help
---

Run one **Pass** (`GLOSSARY.md`, "Pipeline": Enrichment, Pass, Gap, Edit): account for every Gap of the records the Inventory accepted under a root Category, propose a value for each one that has one, and end at the approval table, where the user decides. You order the steps and do the judging; the store validates, stores and logs.

## The request

The skill takes `<entity> [<root category or subject>]`, or `help`.

- `<entity> <root or subject>`: one Pass. A subject in free text ("metropolitane", "parcheggi") is mapped to its root first ([start.md](start.md)).
- `<entity>` alone: one Pass per root Category, in the order `pnpm enrichment pass coverage --entity <entity>` lists them, each ending at its own approval table before the next starts.

Any other request, or one that asks to go around a rule below, gets the guide below word for word, the rule it runs into in one sentence, and the nearest request that fits, written out. Then wait. `help`, or no argument: the guide alone.

```text
enrichment-pass describes the Provisions and Initiatives the Inventory
accepted, one root Category at a time: status, dates, tagline and
description of each, an Initiative's first-named day, costs and targets,
and the Figures, timeline and tables of the most relevant ones, read in Documents, Provision icons, and how relevant each is to the Entity.

  /enrichment-pass <entity> <root category>   one Pass, e.g. "comune-di-milano transport-and-infrastructure"
  /enrichment-pass <entity> <subject>         the same, for the root the subject is under
  /enrichment-pass <entity>                   every root Category, one after the other
  /enrichment-pass help                       this guide

A Pass lists the Gaps of the records under the root (each field it sets out
to fill), accounts for every one (proposed, not found, no fit, not
applicable, or waiting for you) and ends at the approval table: nothing
reaches what citizens see until you approve it there. Every value read in
a Document comes with the exact words it was taken from. Icons are approved on
a contact sheet that draws them as citizens will see them, relevance on a
list ranked by level where you can move a record. Sending the same
request again resumes an interrupted Pass where it stopped.

It will not: decide what counts as a Provision or an Initiative, change a
record's Category or parent, run while a Sweep of the same root is open,
invent a glyph or fetch a logo, or write anything except through
`pnpm enrichment` and `pnpm research edits`.
```

## Rules

- **Writes go through two command lines only**: `pnpm enrichment` (Passes, Gaps) and `pnpm research edits` (deciding and applying Edits). `--help` on each lists every command and its JSON input. Reading the Category tree with `pnpm categories find` is allowed; any other way into the database is not.
- **The database**: local unless the user asks for prod; then every command gets `--prod`. Each command prints its target on stderr first: check it.
- **The tables are the memory.** Every step reads its input from the store and leaves its output there, so a step can be run by an agent that has seen nothing else of the Pass. Hold nothing in the conversation that the next step needs.
- **An API before a page, a page before the browser.** Where a site has an API or open data, that is where to look; `documents fetch` on a page comes next; the user's Chrome is the last resort, for one address both have failed on.
- **Every Gap is accounted for.** Each ends proposed, not found, no fit, not applicable or waiting, with what that outcome must say. Nothing is guessed: a read value comes from a Document the store holds, a judged one from the rules in the step's file.
- **Enrichment never decides what exists.** A record that looks wrong (not a Provision, a duplicate, the wrong Category) is a Gap waiting for an answer that says so, for the user to take to a Sweep.

## Steps

Start with [start.md](start.md): it finds the root, opens or resumes the Pass, and says which step comes next. Then:

| Step | Its input, still to do | File |
|---|---|---|
| Start | The request | [start.md](start.md) |
| Find and Read | `gaps list --pass <id> --outcome open` lists Gaps of read fields (`pnpm -s enrichment fields`) | [find.md](find.md), then [read.md](read.md), per record |
| Judge icons | `gaps list --pass <id> --outcome open` lists `icon` Gaps | [judge-icon.md](judge-icon.md) |
| Judge relevance | Every read Gap has an outcome, and `relevance` Gaps are open | [judge-relevance.md](judge-relevance.md) |
| Approval | Every Gap has an outcome | [approval.md](approval.md) |

Read each step's file when you reach it and follow it to its "Done when".

## A repeated Pass

`pnpm -s enrichment record list --entity <entity>` lists the Entity's records by check day, never checked first and then the oldest, each with its root: which root to run next when the user asks. Approving a Pass sets the check day of each record with every Gap settled and none waiting.

A Pass of a root that was described before makes Gaps only for fields still empty, for those out of date (a status of a record not over, empty or not, a planned end, the target of an Initiative not delivered), for Gaps left not found or not applicable when the record has a new Document, a Document consulted for it has changed, or the status has moved since, for Gaps left no fit when the vocabulary has changed since, and for every relevance judged under an older version of its rubric. A Gap left not found, or an open-ended one, is looked for again only in the Documents that are new or changed ([find.md](find.md)). The open-ended fields (`figures`, `changes`, `artifacts`) apply only to records of relevance 3 or 4: a record judged there gets its Gap from the next Pass on, and again when it has a new or changed Document, or when its status or relevance has moved, whatever it already holds; `artifacts` also on every Pass while a series of the record ends before the last full year and the record is not over. With nothing changed in the world it proposes nothing: a status read again as the record has it is confirmed, with no Edit.

## Subagents

Find and Read run in one subagent per record, covering all its read Gaps at once, several records in parallel. Give each the Pass id, the record id, and the two step files to follow; it collects the record's Documents and returns one outcome per Gap as JSON, recording none. The main context records them (`gaps record`), one at a time, and deals with each refusal (a quote not in its Document: ask the subagent for the exact words, or record not found).

Judging icons stays in one context per leaf Category: siblings must be seen together to tell them apart. Judging relevance stays in one context for the whole root, after every read Gap is settled: the levels are consistent only when judged together.
