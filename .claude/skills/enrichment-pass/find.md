# Find: the Documents of one record

One step of a Pass of Enrichment (`GLOSSARY.md`, "Pipeline": Pass, Gap, Document), run for one record at a time, by the subagent that then reads it ([read.md](read.md)). It stands alone: everything it needs is in the store.

## Input

- The Pass id and the record id.
- The record's brief: `pnpm -s enrichment record brief --pass <pass id> --record <record id>`. The record as it stands, its Gaps in the Pass, and where to look:
  - `documents`: the Documents already linked to the record (its sources), most recent first, each with its Publisher, `own` and `tier`;
  - `own_sites`: the hosts the Entity declared its own in its Sweeps;
  - `collected`: the Documents the Pass already collected for its Gaps (a resumed Pass).

## Output

- Documents collected for the record's open read Gaps: `pnpm -s enrichment documents fetch --gaps <gap id>,<gap id> --url <url>`. One fetch serves every Gap it was collected for: name them all.

## Steps

Look in this order, and stop for a Gap once its value is stated by an official Document:

1. **The record's own Documents.** Read each of `documents` (`pnpm -s enrichment documents text <id> --plain`). They are stored already: nothing to fetch.
2. **The Entity's own sites.** Search each host of `own_sites` for the record (web search with `site:<host>` and the record's names): its page, its deliberation, its plan, its press release. Fetch each page that states something a Gap needs.
3. **The web.** For what is still missing: agencies and companies that run the thing, regional or national sources, news. A news Document is `unverified` and loses to any official one (the tier rule, [read.md](read.md)).

For each address:

1. `documents fetch --gaps ... --url <url>`. It prints the Document with its `change` (`new`, `changed`, `unchanged`: an unchanged page stores nothing, and a page already read in an earlier Pass need not be read again) and its `tier`.
2. When the fetch fails or the text is not the page (a cookie wall, a shell built by scripts): read it through the user's browser (the `claude-in-chrome` tools), save the text in the scratchpad, and `pnpm -s enrichment documents add --gaps ... --url <url> --from <file> --obtained browser`.
3. When the browser cannot reach it either, the Gap waits for a Document: say in `waiting_on` what it should hold and where ([read.md](read.md)).

## Rules

- Collect the page that states the fact, not a search page or a listing.
- A Gap is not found only after all three places were looked in; the Documents consulted are what it was looked for in.
- In a repeated Pass, a Gap reopened by a new Document on the record: read that Document first.

## Done when

Every open read Gap of the record has the Documents that state it collected, or all three places were looked in.
