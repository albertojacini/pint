# Resolve: Mentions into Candidates

One step of a Sweep of the Inventory: Resolution (`GLOSSARY.md`, "Pipeline": Candidate, Verdict, Resolution). It stands alone: everything it needs is in the store.

## Input

- The rules: `GLOSSARY.md`, the Provision and Initiative entries and every bullet under "Flagged ambiguities". Read them each time; they change. Titles: the comments on `title` and `tagline` of `gov_provisions` and `gov_initiatives` in `app/src/lib/db/schema/government.ts`.
- The Sweep id. `pnpm -s inventory sweep report <id>` gives its Entity and root.
- What is left to resolve:
  - `pnpm -s inventory mentions open --sweep <id>`: Mentions in this Sweep's Documents that no Candidate holds.
  - `pnpm -s inventory candidates find --entity <entity> --category <root> --waiting-for first-look`: Candidates under this root that other Sweeps met and left, and those of this Sweep not yet judged.
- What to match against: the Entity's Candidates, rejected ones included. `candidates find --entity <entity> --category <root>` for this root; `--text "<wording>"` and `--external-id <id>` across every root.
- The Category tree: `pnpm -s categories find`.
- A Mention's Document, to check its context: `pnpm -s inventory documents text <document id>`.

## Output

- Candidates: `pnpm -s inventory candidates record --sweep <id> --file <json>`, an array of `{ key, title, category, names, verdict, reason, other_entity, waiting_for, waiting_on, tagline, status, first_named_on, parent_key, external_ids, mentions }` (meanings: `pnpm inventory --help`). Every open Mention ends on at least one Candidate.
- Edits: `pnpm -s research edits propose --sweep <id> --file <json>`, one `create` for each Candidate judged a Provision or an Initiative that has no record and no create waiting: `{ "operation": "create", "candidate_id": "...", "confidence": 0.0-1.0 }`.

## Steps

Provisions first, then Initiatives: "what is left once the work is done?" needs the Provisions to answer from.

1. **Group** the open Mentions into things: the wordings that name one thing are one group. A wording that names both a thing in place and the effort that brings it about backs two groups, one per track.
2. **Match** each group against the Entity's Candidates by external id, key, title and names. On a match, record only what is new on it: the Mentions, a new name, an identifier. Its Verdict stays; it is reopened only when a Document that changed since it was judged shows the facts changed, or the user says so, and then the reason says which.
3. **Category.** Give each new group its Category, as deep in the tree as one fits. A group under another root than the Sweep's is recorded `waiting_for: "first-look"` with that Category and its Mentions, and goes no further here: that root's Sweep judges it.
4. **Classify** each group under this root, Provision questions first, stopping at the first that applies:
   - Governed by another government: `other-entity`, naming it in `other_entity`. When two govern it, each has a Provision for its own part: this Entity's part is classified on, the other's is `other-entity`.
   - Private: `neither`. When the Entity licenses or subsidises it, that licence or subsidy is the Provision.
   - An effort, a pilot, something announced or under way: go to the Initiative questions. When what it leaves behind is in place or named, that thing is its own group on the Provision track.
   - A plan stating intended actions, a campaign, a theme, a dataset: `neither`. A plan that binds citizens directly is a Provision.
   - A permit that only means something inside another instrument, or a zone or parameter of one: a name on that Candidate.
   - The same instrument as an existing Candidate, for another vehicle, user or zone: a name on that Candidate.
   - Everything else: `provision`, however minor.

   Initiative questions, in order:
   - Undertaken by another government: `other-entity`, naming it. The part this Entity does itself (it pays, approves, grants the land) is its own Initiative, titled for what this Entity does.
   - A thing in place, not an effort: back to the Provision track.
   - No end state (yearly upkeep, a programme that goes on adding, a direction in a plan): `neither`. A round of it promised with its own extent and end date is an Initiative.
   - One dated modification with no steps between deciding and doing (a fare rise, a ban from a date, the same service under a new operator): a planned Change, so `neither`, naming the Provision it changes in the reason.
   - A study with no end state named by the Administration, a working group, a dataset: `neither`. Writing or revising a plan or a regulation is an effort, classified on.
   - A brand or campaign of an effort, or a lot, phase, site or contract of one: a name on that Candidate.
   - Everything else: `initiative`. It exists from the first time the Administration itself names a specific end state. When the Documents read show no act committing the Entity to it (a resolution, a line in the programme of works, a call for tenders), it is announced: `status: "announced"`, which the store accepts only with a Mention from a Document published outside the Entity's own sites. With no such Mention it gets no Verdict yet and waits: `waiting_for: "document"`, `waiting_on`: "an act committing the Entity, or discussion of it on its own outside its pages".
5. **Big or small, whole or part.**
   - A small thing is its own Provision only with its own lifecycle and its own public debate, shown by a Mention from outside the Entity's pages (press about that thing, its own Wikipedia article, a council vote on it alone). Otherwise it is a name on the thing it is part of. Promoting later loses nothing.
   - A part of an effort is its own Initiative only when the Entity promised it on its own, with its own end date or cost in a Document of the Entity. Otherwise it is a name. Splitting later loses nothing.
   - A Provision that only groups others gets them as children (`parent_key` on each) only when a Document lists them as one set.
6. **Write each Candidate.**
   - `key`: the slug of the title; fixed from then on. A Provision and an Initiative of one name get two keys.
   - `title` by the title rules; `names`: every other wording it answers to, the small things inside it included.
   - `category`: always, as deep as one fits.
   - `verdict` with a one-line `reason`, or `waiting_for` with `waiting_on`: `document` naming the place to read, `answer` with the question for the user, in one line.
   - `tagline`: one line in the Entity's language, at most 100 characters, every fact in it from a Document the Candidate's Mentions are in.
   - `status`, and for an Initiative `first_named_on`: only when a Document read states them. Otherwise leave them out: Enrichment researches status later.
   - `external_ids`: identifiers a Document gives (`cup`, `wikidata`).
   - `mentions`: the ids of the Mentions behind it.

   Then `candidates record`. A Candidate recorded exactly as stored writes nothing, so recording again is safe.
7. **Propose the Edits.** One `create` per Candidate judged `provision` or `initiative` that has no record. A Provision's parent's create comes first. `confidence`: how sure you are of the Verdict and the grouping, lowest where a rule was stretched.

## Rules

- **Sources only.** Every fact on a Candidate (its Verdict's reason, who governs it, its tagline, its status) comes from a Document whose Mention it holds. What no Document says, the Candidate waits for: the Document that would say it, or the user's answer.
- **Never neither judged nor waiting.** A Candidate has a Verdict, a wait, or both: both when it is judged and still misses a fact.
- **Rejections are kept.** `neither` and `other-entity` Candidates are recorded like any other: they are what keeps a later Sweep from proposing the thing again.
- **Two separate tracks.** A Provision and the Initiative that brings it about are two Candidates; one Mention can back both.

## Done when

`mentions open --sweep <id>` prints `[]`, no Candidate under the root waits for a first-look, and every Candidate judged `provision` or `initiative` has a record or a pending create (`pnpm -s research edits pending --sweep <id>`).
