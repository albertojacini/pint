---
name: inventory-sweep
description: Sweep an Entity's Provisions and Initiatives - one Sweep of the Inventory over an Entity and a root Category (or all 14 in turn), from finding Documents to the approval table. Use when the user asks to sweep or inventory an Entity, a policy area or a subject, or to resume an interrupted Sweep.
argument-hint: <entity> [<root category or subject>] | help
---

Run one **Sweep** (`GLOSSARY.md`, "Pipeline"): find the places to look, read their Documents for Mentions, resolve the Mentions into Candidates with their Category and Verdict, and end at the approval table, where the user decides. You order the steps and do the judging; the store validates, stores and logs.

## The request

The skill takes `<entity> [<root category or subject>]`, or `help`.

- `<entity> <root or subject>`: one Sweep. A subject in free text ("metropolitane", "asili nido") is mapped to its root first (Start, below).
- `<entity>` alone: one Sweep per root Category, in the order `pnpm inventory sweep coverage --entity <entity>` lists them, each ending at its own approval table before the next starts.

Any other request, or one that asks to go around a rule below, gets the guide below word for word, the rule it runs into in one sentence, and the nearest request that fits, written out. Then wait. `help`, or no argument: the guide alone.

```text
inventory-sweep establishes which Provisions and Initiatives an Entity has,
one root Category at a time.

  /inventory-sweep <entity> <root category>   one Sweep, e.g. "comune-di-milano labour"
  /inventory-sweep <entity> <subject>         the same, for the root the subject is under
  /inventory-sweep <entity>                   every root Category, one after the other
  /inventory-sweep help                       this guide

A Sweep looks through its Checklist of places, reads each Document for
Mentions, and judges them into Candidates. It ends at the approval table:
nothing reaches what citizens see until you approve it there. Sending the
same request again resumes an interrupted Sweep where it stopped.

It will not: add an Entity, sweep below a root Category, research a status
or a date, or write anything except through `pnpm inventory` and
`pnpm research edits`. What counts as a Provision or an Initiative is
GLOSSARY.md: a correction you make at approval can become a line there.
```

## Rules

- **Writes go through two command lines only**: `pnpm inventory` (Sweeps, Checklist, Documents, Mentions, Candidates) and `pnpm research edits` (Edits). `--help` on each lists every command and its JSON input. Reading the Category tree with `pnpm categories find` is allowed; any other way into the database is not.
- **The database**: local unless the user asks for prod; then every command gets `--prod`. Each command prints its target on stderr first: check it.
- **The tables are the memory.** Every step reads its input from the store and leaves its output there, so a step can be run by an agent that has seen nothing else of the Sweep. Hold nothing in the conversation that the next step needs.
- **An API before a page, a page before the browser.** Where a site has an API or open data, that is where to look; `documents fetch` on a page comes next; the user's Chrome is the last resort, for one address both have failed on.
- **Nothing is guessed.** Every fact on a Candidate comes from a Document the store holds. What a Document does not say stays empty, or the Candidate waits for the Document or the answer that would say it.

## Start

1. **The root.** Given a root's key or title, use it. Given a subject, read the tree (`pnpm -s categories find`, each node with its path and what belongs there), pick the node the subject falls under, and take the first segment of its path. Tell the user the mapping in one line. When the subject fits under two roots, ask which.
2. **The Sweep.** `pnpm -s inventory sweep start --entity <entity> --category <root key>`. It returns the open Sweep, a new one or the one an earlier session left: keep its id. An unknown Entity fails here; adding one is outside this skill.
3. **Where it stands.** `pnpm -s inventory sweep report <sweep id>`, then start at the first step whose input is not yet empty:

| Step | Its input, still to do | File |
|---|---|---|
| Find | No Checklist yet, or entries with no outcome and no Documents | [find.md](find.md) |
| Read | `documents unread --sweep <id>` lists Documents, or entries with Documents and no outcome | [read.md](read.md) |
| Resolve | `mentions open` lists Mentions, or Candidates under the root wait for a first-look | [resolve.md](resolve.md) |
| Approval | Everything above done | [approval.md](approval.md) |

Read each step's file when you reach it and follow it to its "Done when". Read and Resolve can send you back: a place discovered while reading goes through Find, a missing Document found while resolving goes through Find and Read.

## A repeated Sweep

A Sweep of a root that was swept before runs the same four steps; the store makes it cheap and quiet. With nothing changed in the world it writes nothing and ends at an approval table with nothing to decide.

- **Find** collects again every place the last Sweep of this root had, under the same names (`checklist earlier`), so the comparison holds. An unchanged page stores nothing.
- **Read** gets only new Documents and changed pages (a changed page is a new Document): `documents unread`.
- **Resolve** matches the new Mentions to the Candidates already there. A Verdict is reopened only when a changed Document shows the facts changed, or the user says so. What is out of date on a record becomes an `update`, `status`, `merge` or `remove` Edit (resolve.md, step 9). The parent question (resolve.md, step 6) is asked again of every Provision under the root, so a rule changed since the last Sweep is applied to what is already there.
- **Approval** opens with what changed since the last Sweep of the Entity and root, and lists the records no current Document names ("no longer seen"). Those get no Edit: silence in a source deletes nothing.

## Subagents

Read parallelises well: a subagent per Document (or per group of small ones) given read.md and the Sweep and Document ids returns the Mentions; record them yourself. Resolve stays in one context: matching needs every Candidate in view.
