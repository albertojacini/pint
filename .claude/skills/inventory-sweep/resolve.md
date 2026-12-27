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
- Edits: `pnpm -s research edits propose --sweep <id> --file <json>`, one `create` for each Candidate judged a Provision or an Initiative that has no record and no create waiting: `{ "operation": "create", "candidate_id": "...", "confidence": 0.0-1.0 }`. In a repeated Sweep, also the `update`, `status`, `merge` and `remove` Edits of step 9 (`pnpm research --help` has each one's input).

## Steps

Provisions first, then Initiatives: "what is left once the work is done?" needs the Provisions to answer from.

1. **Group** the open Mentions into things: the wordings that name one thing are one group. A wording that names both a thing in place and the effort that brings it about backs two groups, one per track.
2. **Match** each group against the Entity's Candidates by external id, key, title and names. On a match, record only what is new on it: the Mentions, a new name, an identifier. Its Verdict stays; it is reopened only when a Document this Sweep found new or changed shows the facts changed, or the user says so. Then record the new Verdict and its reason with `"reopen": { "document": "<that Document's id>" }` or `"reopen": { "user": "<what the user said>" }`: the store refuses a changed Verdict without it, and logs which reopened it. In a repeated Sweep most open Mentions come from changed pages and match a Candidate already there: adding them is the whole of the work, unless the page now says something else about it (step 9).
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
   - A small thing that does pass that test is its own Provision and a child of the thing it is part of: it gets that Candidate's key as `parent_key`. Promoting a part never cuts it loose.
6. **Arrange.** With every Candidate under the root judged a Provision in view, those of earlier Sweeps included (`candidates find --entity <entity> --category <root>`), ask of each: does it exist only inside another Provision of the Entity? The test is the glossary's ("Parent and child"): if the other ended tomorrow, would this one still have anything to apply to? If not, it is a child, and gets `parent_key`.
   - The evidence is a Document: a Mention whose wording or context places the thing inside the other ("nei cimiteri comunali", "degli edifici ERP", "tramite l'agenzia"), or lists it as one of its parts. Read the Mentions of both Candidates, and the Document around them when the context is short. A title that sounds related is not evidence.
   - A parent may sit under another sub-area or another root; the child keeps its own Category.
   - Sharing a Category, an office or a user is not a reason. A parent that would hold everything in its Category is refused: the Category already says it.
   - A Provision that only groups others, with nothing of its own, is recorded, and gets them as children, only when a Document lists them as one set (the legal list of stakes, a service contract). No parent is made because a sub-area is long.
   - A Candidate that already has its record and gains or changes its parent gets an `update` Edit with `parent_id` (step 9), naming the Documents that show it.
7. **Write each Candidate.**
   - `key`: the slug of the title; fixed from then on. A Provision and an Initiative of one name get two keys.
   - `title` by the title rules; `names`: every other wording it answers to, the small things inside it included. They are shown to citizens as the record's other names when it is created.
   - `category`: always, as deep as one fits.
   - `verdict` with a one-line `reason`, or `waiting_for` with `waiting_on`: `document` naming the place to read, `answer` with the question for the user, in one line.
   - `tagline`: one line in the Entity's language, at most 100 characters, every fact in it from a Document the Candidate's Mentions are in.
   - `status`, and for an Initiative `first_named_on`: only when a Document read states them. Otherwise leave them out: Enrichment researches status later.
   - `external_ids`: identifiers a Document gives (`cup`, `wikidata`).
   - `mentions`: the ids of the Mentions behind it.
   - `parent_key`: the key of the Candidate it is a child of (step 6), when it has one.
   - `reopen`: only when changing a Verdict already given (step 2).

   Then `candidates record`. A Candidate recorded exactly as stored writes nothing, so recording again is safe.
8. **Propose the Edits.** One `create` per Candidate judged `provision` or `initiative` that has no record. A Provision's parent's create comes first. `confidence`: how sure you are of the Verdict, the grouping and the parent, lowest where a rule was stretched or a parent rests on a single Mention.

9. **What is out of date** (a repeated Sweep, or a correction at approval). For a Candidate that has its record, when a Document of this Sweep (new, or changed since the Verdict) shows the record is wrong, re-record the Candidate first, then propose the Edit that brings the record in line, naming in `document_ids` the Documents that show it:
   - **update**: a corrected title, tagline, Category or parent. Applied, a new parent is also set on the record's Candidates. `{ "operation": "update", "candidate_id", "payload": { "title"?, "tagline"?, "category_id"? (a key), "parent_id"? (the parent's record) }, "document_ids", "confidence" }`. Other names need no Edit of yours: when you attach a Mention with a new wording to a Candidate that has its record, or add to its `names`, the store proposes the Edit that adds it to the record, for the user to decide with the rest. One Edit holds all the new names of a record: when the user refuses only some, propose an `update` with the whole list they want (`"other_names": [...]`), since a refused Edit's names are not proposed again.
   - **status**: the thing ended, was suspended, or was dropped in the world, as a Document states. The record stays. `{ "operation": "status", "candidate_id", "payload": { "status" }, "document_ids", "dated"? (the day the Document bears, YYYY-MM-DD, when it bears one), "confidence" }`. Replacing a known status leaves a Change of that day on the record's timeline. Never from a page's silence.
   - **merge**: two records found to be one thing. Keep the one whose title fits the title rules; the other goes, and everything that pointed at it (its Candidate, its sources, its children, the Initiatives targeting it) points at the one kept. Record the name of the one that goes on the kept Candidate. `{ "operation": "merge", "target_id": <kept record>, "merge_source_id": <record that goes>, "confidence" }`.
   - **remove**: a record that was never right (judged wrongly, not ended). Re-record its Candidate with the rejecting Verdict (`neither` or `other-entity`), its reason and what reopened it (`reopen`, step 2) first: the store refuses a remove otherwise, and the Candidate keeps that Verdict so no later Sweep proposes it again. `{ "operation": "remove", "candidate_id", "confidence" }`. A thing that existed and ended is a status Edit, never a remove.

   A record no current Document names (the approval table's "no longer seen") gets none of these from that silence alone: an Edit needs a Document that says what happened.

## Rules

- **Sources only.** Every fact on a Candidate (its Verdict's reason, who governs it, its tagline, its status) comes from a Document whose Mention it holds. What no Document says, the Candidate waits for: the Document that would say it, or the user's answer.
- **Never neither judged nor waiting.** A Candidate has a Verdict, a wait, or both: both when it is judged and still misses a fact.
- **Rejections are kept.** `neither` and `other-entity` Candidates are recorded like any other: they are what keeps a later Sweep from proposing the thing again.
- **Two separate tracks.** A Provision and the Initiative that brings it about are two Candidates; one Mention can back both.

## Done when

`mentions open --sweep <id>` prints `[]`, no Candidate under the root waits for a first-look, every Provision Candidate under the root has been asked the parent question, every Candidate judged `provision` or `initiative` has a record or a pending create (`pnpm -s research edits pending --sweep <id>`), and every record a Document of this Sweep shows out of date has its Edit pending. A Candidate whose create the user refused is not proposed again: approval re-records its Verdict.
