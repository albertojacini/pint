# Read: Mentions from Documents

One step of a Sweep of the Inventory (`GLOSSARY.md`, "Pipeline": Document, Mention). It stands alone: everything it needs is in the store.

## Input

- The Sweep id. `pnpm -s inventory documents unread --sweep <id>`: the Documents this step reads, new ones and changed pages. One read before (whole by any Sweep, or for this root by a Sweep of it) is not listed: its Mentions are already stored, so an unchanged page in a repeated Sweep costs nothing here. `checklist show --sweep <id>` gives the same with every entry and Document (`read`: `whole`, `category`, or `null`).
- A changed page is a new Document, read in full like a new one: record every wording it has, including those its old version had. Its Mentions are matched to the existing Candidates in Resolve.
- The root Category and what belongs under it: `pnpm -s categories find --text "<root title>"`.
- A Document's text: `pnpm -s inventory documents text <document id>`.

## Output

- Mentions: `pnpm -s inventory mentions record --sweep <id> --document <document id> --json '[{"wording": "...", "context": "..."}]'`.
- The Document marked read: `pnpm -s inventory documents read --sweep <id> --document <document id> --scope whole|category`.
- Each entry whose Documents are all read: `pnpm -s inventory checklist close --sweep <id> --place "<place>" --outcome read`. When a large Document was read in part, say which part in `--reason` ("Missione 15 and the keyword search for lavoro, formazione").

## Steps

For each Document `documents unread` lists:

1. **Whole or in part.** A Document you can read through is read **whole**, for every root: its Mentions serve every later Sweep, which will not read it again. A large one (a DUP, a budget, a programme of hundreds of lines in many policy areas) is read **for this root only**: save its text with `documents text <id> --plain > <scratchpad file>`, read the sections of the root (its mission, its chapter), then search the whole text for the root's subjects and read around each hit.
2. **Extract every Mention.** A Mention is the exact wording under which the Document names one thing that could be an Entity's Provision or Initiative: a service, an instrument, a permit, an asset, a network, a zone, an ownership stake, a plan, a programme, a work, a project, a pilot, a campaign. Record each wording as it stands, the same thing under three wordings as three Mentions, and the names of small things (each zone, each line, each lot) as Mentions of their own. `context` is at most one sentence from the Document around the wording, kept when it carries what judging needs: who runs it, since when, where it stands, an identifier such as a CUP. When the Document presents the thing inside another, or as one of a set, say so there, after the sentence: the heading or list it stands under and what it is listed with ("under 'Servizi cimiteriali', listed with cremazione and concessioni"). Resolve decides parents from this and cannot see the page's layout.
3. **Record, then mark.** `mentions record` the Document's Mentions (in batches if many), then `documents read` with the scope of step 1.
4. **Close the entry** once each of its Documents is read.

## Rules

- **Kind-blind.** A Mention says what the Document names, never what it is: Provision, Initiative, neither and another Entity's are decided in Resolve. Record things of other governments and private things too; a wording that names nothing (a heading, an office, a generic phrase like "servizi online") is not a Mention. A heading that names nothing still goes in the context of the Mentions under it.
- **Every root, when read whole.** A Document read whole is never read again, so record the things of every root it names, not only this Sweep's. Read in part, record those of this root only.
- **Places it points to.** A Document that names a source this Sweep has not got (a list of projects, a regulation, an annex) sends it to Find: add the place to the Checklist and collect it, then read it here.
- A Mention is never changed: one recorded twice is kept as it was first.

## Done when

`documents unread` prints `[]` and `checklist show` has no entry without an outcome. That is the bar Resolve starts from: every Checklist entry accounted for.
