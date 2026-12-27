# Read: status, dates, description, costs, targets and Figures of one record

One step of a Pass of Enrichment (`GLOSSARY.md`, "Pipeline": Pass, Gap, Edit), run for one record at a time by a subagent, after [find.md](find.md). The subagent reads; the main context records. It stands alone: everything it needs is in the store.

## Input

- The record's brief: `pnpm -s enrichment record brief --pass <pass id> --record <record id>`, its open read Gaps (`status`, `starts_on`, `ends_on`, `started_on`, `target_on`, `ended_on`, `description`, and on the most relevant records `figures`; for an Initiative also `first_named_on`, `planned_cost`, `actual_cost`, `targets`), the Documents found for it, and the `figures` it already has.
- For `targets`, the Provisions it may target: `pnpm -s enrichment record targets --pass <pass id>` lists the Entity's own under the root, and `--entity <slug>` another Entity's.
- Each Document's text: `pnpm -s enrichment documents text <id> --plain`.

## Output

The subagent returns, for each open read Gap of the record, one JSON outcome as `pnpm -s enrichment gaps record --gap <gap id>` takes it (`--help` lists them), and nothing else. The main context records them one by one, and reads back each refusal to the subagent or settles it itself.

## The fields

- **status**: what the Documents say the thing is now. Provision: `planned`, `active`, `suspended`, `ended`. Initiative: `planned`, `in_progress`, `delivered`, `dropped` (`announced` is the Inventory's, never proposed here).
- **dates**, as `YYYY-MM-DD`: `starts_on`, `ends_on` (Provision: since when and until when citizens live with it); `started_on` (works or delivery begun), `target_on` (the deadline the Entity is committed to today: a postponement replaces the earlier date; when Documents give both, record both as readings and the most recent wins), `ended_on` (delivered or dropped) for an Initiative. A month alone is its last day for an end or a target, its first for a start; a year alone is not a day: leave it not found and say so in the Gap's question if it matters.
- **first_named_on** (Initiative), as `YYYY-MM-DD`: the first day the Administration itself named this end state, in its own plan, programme, press release or statement (`GLOSSARY.md`, Initiative). Not a newspaper's first mention, not the day of a later act that committed to it. The Administration that launched it is set from this day when its Edit is applied: no Gap of its own. When no Administration of the Entity was in office that day, the store makes the Gap wait for the user's answer.
- **planned_cost** (Initiative): the Entity's own share committed today (the latest act that set or changed it; a revision replaces the earlier cost), in whole units of the currency (EUR: `1200000`, never `1.2` or `"1,2 mln"`). Not the total cost of the work, not what the State, the Region or others co-fund. A Document giving only the total of a shared work, with no split, leaves the Gap not found, with the total noted in its `reason`: `{"outcome": "not-found", "consulted_ids": [...], "reason": "Total 1.2 bn (State, Region, Comuni), no share stated"}`. An Initiative the Entity alone funds has its total as its share only when a Document says it funds it alone.
- **actual_cost** (Initiative): only when a Document states money spent, or the final cost; a budget, a tender's base or an award is not spent money.
- Costs come in euros: give `"currency": "XXX"` next to the value only for another currency.
- **targets** (Initiative): the Provisions it creates, changes or ends, each with its effect (`creates`, `changes`, `ends`) and the exact words that show it. A target may be another Entity's Provision (a metro line extended into the next city). Only a Provision that exists: one the Inventory has not accepted is not a target yet; say so in a Gap waiting for an answer.
- **figures**: the record's terms and extents, the numbers a citizen would cite: a fare, the stations, the kilometres, the homes, the trees, the users in a year. Not every number of a Document: no article, act or tender numbers, no dates, no costs of an Initiative (they have their fields), no intermediate quantities. Few and telling: seldom more than six labels.
  - `standing`: `observed` is what is, or was, as of a day; `intended` is what was promised, whether or not it came about. A forecast or a target is intended; a count is observed.
  - An intended Figure of an Initiative is an extent of what it delivers, where more is more (homes, kilometres, stations): it is compared with the observed one of the same label to say whether less was delivered than promised. Never a number meant to go down. When Documents give an earlier and a later promise, record both, each with its own due `day`. The one due first is taken as the first promise, so record a later promise only when its day is after the first one's: with the same day, an earlier one or none, record the first promise alone, and never correct it to the later number. What is delivered is then still compared with what was first promised.
  - `label`: at most 5 words, in the Entity's language, without the number, the unit or the year ("Stazioni", "Tariffa ordinaria"). When the record has a Figure of the same thing, reuse its label and unit exactly: a newer number is a new Figure under the same label, and the older stays. An intended and an observed Figure of the same thing share their label.
  - `unit`: always given, one per label ("stazioni", "km", "€", "%"); `value` is the plain number (`1200000`, `7.5`), converted to the label's unit.
  - `day` of an observed Figure: the day the Document says it refers to; else the day the Document bears; else the day it was fetched. A year alone is its 31 December, a month alone its last day. Of an intended one: the day it is due, by the same rule, left out when none is stated.
  - A Figure the record has with the same label, standing and day, but another number, is corrected by what you record: do it only when the Document shows that the number was wrong, or was restated.
- **description**: composed, not quoted. 2 to 4 sentences, plain and factual: what it is, for whom, where, since when. Every claim backed by the Documents cited, in the Entity's language (Italian for Milano), no judgement, no figure that is not also in a structured field: a date, a cost, or one of the record's Figures (`figures` in the brief). At most 600 characters.

## Recording

- **A value from one Document**: `{"outcome": "proposed", "value": "2012-01-16", "confidence": 0.9, "document_id": "<id>", "quote": "<the exact words>", "dated": "2024-03-05"}`. `dated` is the day the Document bears (its publication or update date): leave it out when it shows none, never guess it. A value that replaces another leaves a Change on the record's timeline, dated by it. The quote is copied from the Document's text, as short as still shows the value; the store refuses a quote the text does not hold.
- **A value several Documents state, or disagree on**: `{"outcome": "proposed", "confidence": 0.8, "readings": [{"value", "quote", "document_id", "dated"}, ...]}`, one reading per Document, `dated` as above. The store applies the tier rule: a higher Publisher tier wins (official > verified > unverified; the Entity's own sites are official); within a tier the most recent Document wins, and the older values are kept on the Gap; two official Documents of about the same date that contradict each other make the Gap wait for the user's answer.
- **A description**: `{"outcome": "proposed", "value": "<text>", "confidence": 0.8, "cited_ids": ["<id>", ...]}`.
- **A cost**: `{"outcome": "proposed", "value": 1200000, "confidence": 0.8, "document_id": "<id>", "quote": "<the exact words>"}` (or `readings`), plus `"currency"` when not EUR.
- **Targets**: one outcome for the Gap, one entry per target, each with its own Document and quote: `{"outcome": "proposed", "confidence": 0.7, "value": [{"provision_id": "<id>", "effect": "creates", "document_id": "<id>", "quote": "<the exact words>"}, ...]}`. Each target becomes its own `target` Edit, approved or rejected on its own. Targets the Initiative already has are left as they are.
- **Figures**: one outcome for the Gap, one entry per Figure, each with its own Document and quote: `{"outcome": "proposed", "confidence": 0.8, "value": [{"label": "Stazioni", "value": 21, "unit": "stazioni", "standing": "observed", "day": "2024-12-31", "document_id": "<id>", "quote": "<the exact words>"}, ...]}`. Each becomes its own `figure` Edit. Those the record already has are left as they are; when the Documents give only those, the Gap is confirmed.
- **Not found**: `{"outcome": "not-found", "consulted_ids": ["<id>", ...]}`, every Document read for it.
- **Not applicable**: `{"outcome": "not-applicable", "reason": "<one sentence>"}` (an end date on something still running with no end planned).
- **Waiting**: `{"outcome": "waiting", "waiting_for": "document", "waiting_on": "<what the Document should hold, and where>"}` when a site refuses fetching; `"waiting_for": "answer"` with the question when only the user can say.
- A value the record already has is recorded as confirmed by the store, with no Edit: record it as found all the same, so the Gap is accounted for.

## Rules

- A value is what the Document states, not what follows from it. "Lavori in corso" is `in_progress`; a tender awarded is not.
- Confidence: 0.9 for an official Document stating the field outright, 0.7 for a value read between lines or from a verified source, 0.5 or less for an unverified one.
- Never propose a value the Documents do not state. An empty field stays empty, as not found.

## Done when

Every read Gap of the record has an outcome: `pnpm -s enrichment gaps list --pass <id> --outcome open` lists none of its read Gaps.
