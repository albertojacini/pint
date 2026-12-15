# Read: Mentions from Documents

One step of a Sweep of the Inventory (`GLOSSARY.md`, "Pipeline": Document, Mention). It stands alone: everything it needs is in the store.

## Input

- The Sweep id. `pnpm -s inventory checklist show --sweep <id>`: each entry with its Documents; each Document says how much of it has been read for this Sweep's root (`read`: `whole`, `category`, or `null`). The Documents with `read: null` are this step's work. One read before, by any Sweep, is not read again: its Mentions are already stored.
- The root Category and what belongs under it: `pnpm -s categories find --text "<root title>"`.
- A Document's text: `pnpm -s inventory documents text <document id>`.

## Output

- Mentions: `pnpm -s inventory mentions record --sweep <id> --document <document id> --json '[{"wording": "...", "context": "..."}]'`.
- The Document marked read: `pnpm -s inventory documents read --sweep <id> --document <document id> --scope whole|category`.
- Each entry whose Documents are all read: `pnpm -s inventory checklist close --sweep <id> --place "<place>" --outcome read`. When a large Document was read in part, say which part in `--reason` ("Missione 15 and the keyword search for lavoro, formazione").

## Steps

For each Document with `read: null`:

1. **Whole or in part.** A Document you can read through is read **whole**, for every root: its Mentions serve every later Sweep, which will not read it again. A large one (a DUP, a budget, a programme of hundreds of lines in many policy areas) is read **for this root only**: save its text with `documents text <id> --plain > <scratchpad file>`, read the sections of the root (its mission, its chapter), then search the whole text for the root's subjects and read around each hit.
2. **Extract every Mention.** A Mention is the exact wording under which the Document names one thing that could be an Entity's Provision or Initiative: a service, an instrument, a permit, an asset, a network, a zone, an ownership stake, a plan, a programme, a work, a project, a pilot, a campaign. Record each wording as it stands, the same thing under three wordings as three Mentions, and the names of small things (each zone, each line, each lot) as Mentions of their own. `context` is at most one sentence from the Document around the wording, kept when it carries what judging needs: who runs it, since when, where it stands, an identifier such as a CUP.
3. **Record, then mark.** `mentions record` the Document's Mentions (in batches if many), then `documents read` with the scope of step 1.
4. **Close the entry** once each of its Documents is read.

## Rules

- **Kind-blind.** A Mention says what the Document names, never what it is: Provision, Initiative, neither and another Entity's are decided in Resolve. Record things of other governments and private things too; a wording that names nothing (a heading, an office, a generic phrase like "servizi online") is not a Mention.
- **Every root, when read whole.** A Document read whole is never read again, so record the things of every root it names, not only this Sweep's. Read in part, record those of this root only.
- **Places it points to.** A Document that names a source this Sweep has not got (a list of projects, a regulation, an annex) sends it to Find: add the place to the Checklist and collect it, then read it here.
- A Mention is never changed: one recorded twice is kept as it was first.

## Done when

`checklist show` has no Document with `read: null` and no entry without an outcome. That is the bar Resolve starts from: every Checklist entry accounted for.
