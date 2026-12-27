# Find: the Documents of one record

One step of a Pass of Enrichment (`GLOSSARY.md`, "Pipeline": Pass, Gap, Document), run for one record at a time, by the subagent that then reads it ([read.md](read.md)). It stands alone: everything it needs is in the store.

## Input

- The Pass id and the record id.
- The record's brief: `pnpm -s enrichment record brief --pass <pass id> --record <record id>`. The record as it stands, its Gaps in the Pass, and where to look:
  - `documents`: the Documents already linked to the record (its sources), most recent first, each with its Publisher, `own` and `tier`;
  - `own_sites`: the hosts the Entity declared its own in its Sweeps;
  - `consulted_before`: in a repeated Pass, the Documents an earlier Pass consulted for the same fields and did not find them in (for `figures`, `changes` and `artifacts`, whatever it found, those they were read in included), each with its `fields` and `newer` (the id of its address's latest snapshot when the text has changed since, else null);
  - `collected`: the Documents the Pass already collected for its Gaps (a resumed Pass).

## Output

- Documents collected for the record's open read Gaps: `pnpm -s enrichment documents fetch --gaps <gap id>,<gap id> --url <url>`. One fetch serves every Gap it was collected for: name them all.

## Steps

In a repeated Pass, a Gap left not found before, or one of `figures`, `changes` or `artifacts`, is looked for only in Documents that are new or changed since: first the `newer` snapshot of each Document of `consulted_before` (read it, it is stored), then any of `documents` not in `consulted_before`, then new addresses. A Document of `consulted_before` for that Gap's field with `newer` null is not read again, and an address it was at is fetched again only to see whether it changed (`documents fetch`: read it only when `change` is `changed`). An `artifacts` Gap may also be open because a series of the record ends before the last full year: look for its newer periods first where the series came from (the Documents of `consulted_before`, fetched again, and the newer edition of the same file or report). The places below are looked in on those terms.

At every source, an API or open data comes first, then the page with `documents fetch`, and the user's browser last, for one address both have failed on: never to search or browse a site. The APIs known are under "APIs" in [advice-italian-comune.md](../inventory-sweep/advice-italian-comune.md); one found is added there. To find things, query an API directly with `curl`, under a generic client name and with no personal data. When its answer is itself the evidence (a project's cost and dates), collect the narrowest query that gives it with `documents fetch`.

Look in this order, and stop for a Gap once its value is stated by an official Document (`figures` and `changes` have no single value: take them from the Documents collected for the other Gaps, and search on only when those give none; for `changes`, then look for the acts and the news of each stage):

1. **The record's own Documents.** Read each of `documents` (`pnpm -s enrichment documents text <id> --plain`). They are stored already: nothing to fetch.
2. **The Entity's own sites.** Search each host of `own_sites` for the record (web search with `site:<host>` and the record's names): its page, its deliberation, its plan, its press release. Fetch each page that states something a Gap needs.
3. **The web.** For what is still missing: agencies and companies that run the thing, regional or national sources, news. A news Document is `unverified` and loses to any official one (the tier rule, [read.md](read.md)).

For each address:

1. `documents fetch --gaps ... --url <url>`. It prints the Document with its `change` (`new`, `changed`, `unchanged`: an unchanged page stores nothing, and a page already read in an earlier Pass need not be read again) and its `tier`.
2. An address that does not exist gets one attempt: search for the page by its title, rather than trying variants of the address (`/w/`, `/-/`, `/en/`, accents). When the failure names another address, that is the one to collect.
3. When the fetch fails any other way (403, 429, no answer) or the text is not the page (a cookie wall, a shell built by scripts): look for an API that gives the same thing. Only when there is none, read it through the user's browser (the `claude-in-chrome` tools), save the text in the scratchpad, and `pnpm -s enrichment documents add --gaps ... --url <url> --from <file> --obtained browser`.
4. When the browser cannot reach it either, the Gap waits for a Document: say in `waiting_on` what it should hold and where ([read.md](read.md)).

**Data files, for a record with an open `artifacts` Gap.** A table comes from data, not from prose: look for it on its own, after the three places above.

1. The open-data portals: the Entity's (CKAN: `package_search`, then the files of the dataset), the region's, and the national ones that hold the thing (OpenCoesione, ISTAT). Search by the record's names and by what is counted (`passeggeri`, `ingressi`, `importi`).
2. The body that runs the thing: its statistics page, and the tables of its yearly report or budget, a Document per year when each holds one year.
3. Collect the data itself with `documents fetch`, not the page that lists it: the CSV or JSON address of the file, or the narrowest API query that gives the rows needed (`datastore_search?resource_id=<id>&limit=200`). A spreadsheet (`.xlsx`) is refused as a binary file: take the CSV or the API of the same dataset; when there is none, save the sheet as CSV and store it with `documents add --url <address of the spreadsheet> --from <file>.csv --obtained supplied`, values untouched.

## Rules

- Collect the page that states the fact, not a search page or a listing.
- A Gap is not found only after all three places were looked in; the Documents consulted are what it was looked for in.
- In a repeated Pass, a Gap reopened by a new or changed Document: read that Document first. Its "not found" again lists every Document consulted, those of the earlier Pass included.

## Done when

Every open read Gap of the record has the Documents that state it collected, or all three places were looked in.
