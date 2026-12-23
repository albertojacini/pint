# Find: the Checklist and its Documents

One step of a Sweep of the Inventory (`GLOSSARY.md`, "Pipeline": Sweep, Checklist, Document). It stands alone: everything it needs is in the store.

## Input

- The Sweep id. `pnpm -s inventory sweep report <sweep id>` gives its Entity, its root Category and its Checklist so far.
- The advice for the Entity's type: [advice-italian-comune.md](advice-italian-comune.md) for an Italian comune. For another type there is none yet: work from the other two sources, and propose a new advice file at approval.
- Where earlier Sweeps of the Entity looked, under every root: `pnpm -s inventory checklist earlier --entity <entity>`. Each place, its address, how it ended each time and what it gave.
- Web search, for the places of this Entity and this root that neither of the above names: the comune's pages on the root's subjects, its agencies and companies in the root, its plans.

## Output

- Checklist entries: `pnpm -s inventory checklist add --sweep <id> --json '[{"place": "...", "url": "..."}]'`. A place is a source, not a page ("Service catalogue", "Programme of public works"); name it the way the earlier Sweeps did, so the same place keeps one name across Sweeps.
- Documents collected under them, and entries closed as `unavailable` or `not-applicable`. Entries are closed as `read` by the Read step, after their Documents are read.

## How to get at a source

In this order, always; go down a step only when the one above does not have it:

1. **An API or open data.** The ones known are under "APIs" in [advice-italian-comune.md](advice-italian-comune.md). For any other site that lists things (a portal, a registry, an agency), look for one before reading its pages: its developer or open data page, a web search for "<site> API". One found is added to that list.
   - To find things (a search, a list of names), query it directly with `curl`, under a generic client name and with no personal data: nothing is stored. An answer can be an error with status 200: read it.
   - When the answer is itself the evidence (the row of a project, the record of a dataset), collect the narrowest query that gives it: `documents fetch --url <the query's address>`.
2. **The page**, with `documents fetch`.
3. **The user's browser**, for one address the two above failed on. Never to search or browse a site.

## Steps

1. **Draw up the Checklist.** Add every place from the three inputs that can hold things of this root: each advice row that applies, each earlier place that served this root or is shared by all (the service catalogue, the DUP), and each place web search turns up. Done when every advice row and every earlier place is on the Checklist or left off for a reason you can state.

   In a repeated Sweep of this root, every place its last Sweep had goes on the Checklist under the same name and with the addresses it collected (`checklist earlier`: the places whose `sweeps` include this root): the approval table compares the two Sweeps by place name and by address, and lists a place or an address left out. A place renamed shows as one dropped and one added.
2. **Collect each entry's Documents.** For each entry with no outcome and no Documents, find the addresses that hold its things for this root (the index page and the pages under it that name things; the one section of a large document) and collect each:
   1. `pnpm -s inventory documents fetch --sweep <id> --place "<place>" --url <url>`. It stores the text and says whether it is `new`, `changed` or `unchanged`; an unchanged page stores nothing. In a repeated Sweep, fetch each address the last Sweep collected again, plus whatever the place now links to that names things.
      Check `own` on what it prints. A page of the Entity's own site (its domain, a subdomain of it, a site the Entity runs under another domain) that comes back `"own": false` is a site not declared yet: `pnpm -s inventory sites declare --sweep <id> --url <url>`. Every Document on that host, stored or to come, is then the Entity's own: nothing is fetched again. Declare only a site the Entity itself publishes; an agency's or company's site stays outside.
      An address that redirects to another page fails, naming where it led: a moved page is collected at its new address; one that leads to the home page or a search page is gone, and the place is looked for anew or closed `unavailable` with that reason. An address that does not exist gets one attempt: search for the page by its title, rather than trying variants of the address (`/w/`, `/-/`, `/en/`, accents). When the failure names another address, that is the one to collect.
   2. When the fetch fails any other way (403, 429, no answer), or the text is clearly not the page (a cookie wall, an empty shell built by scripts): look for an API that gives the same thing. Only when there is none, read the page through the user's browser (the `claude-in-chrome` tools: navigate, then get the page text), save the text to a file in the scratchpad, and `pnpm -s inventory documents add --sweep <id> --place "<place>" --url <url> --from <file> --obtained browser`.
   3. When the browser cannot reach it either: ask the user for the page or the file, and store it with `documents add ... --from <file>` (`--obtained supplied` is the default).
   4. When none of these works: `pnpm -s inventory checklist close --sweep <id> --place "<place>" --outcome unavailable --reason "<how it answered>"`.
3. **Not applicable.** An entry the Entity has no such place for: `checklist close ... --outcome not-applicable --reason "<one sentence>"`.

## Rules

- A Document is a page or a file as it was today, with its address. Collect the page that names things, not a search result page or a listing that only links to them.
- A place found later, while reading or resolving, is added to the Checklist then and collected the same way: the Checklist grows as the Sweep goes.
- An entry is closed `unavailable` only after an API was looked for, and the browser and the user were asked; the reason says how the address answered.

## Done when

Every entry on the Checklist has Documents or an outcome, and `pnpm -s inventory checklist show --sweep <id>` shows it.
