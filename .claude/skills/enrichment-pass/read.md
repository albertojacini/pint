# Read: status, dates and description of one record

One step of a Pass of Enrichment (`GLOSSARY.md`, "Pipeline": Pass, Gap, Edit), run for one record at a time by a subagent, after [find.md](find.md). The subagent reads; the main context records. It stands alone: everything it needs is in the store.

## Input

- The record's brief: `pnpm -s enrichment record brief --pass <pass id> --record <record id>`, its open read Gaps (`status`, `starts_on`, `ends_on`, `started_on`, `target_on`, `ended_on`, `description`), and the Documents found for it.
- Each Document's text: `pnpm -s enrichment documents text <id> --plain`.

## Output

The subagent returns, for each open read Gap of the record, one JSON outcome as `pnpm -s enrichment gaps record --gap <gap id>` takes it (`--help` lists them), and nothing else. The main context records them one by one, and reads back each refusal to the subagent or settles it itself.

## The fields

- **status**: what the Documents say the thing is now. Provision: `planned`, `active`, `suspended`, `ended`. Initiative: `planned`, `in_progress`, `delivered`, `dropped` (`announced` is the Inventory's, never proposed here).
- **dates**, as `YYYY-MM-DD`: `starts_on`, `ends_on` (Provision: since when and until when citizens live with it); `started_on` (works or delivery begun), `target_on` (the date promised for delivery), `ended_on` (delivered or dropped) for an Initiative. A month alone is its last day for an end or a target, its first for a start; a year alone is not a day: leave it not found and say so in the Gap's question if it matters.
- **description**: composed, not quoted. 2 to 4 sentences, plain and factual: what it is, for whom, where, since when. Every claim backed by the Documents cited, in the Entity's language (Italian for Milano), no judgement, no figure that is not also in a structured field. At most 600 characters.

## Recording

- **A value from one Document**: `{"outcome": "proposed", "value": "2012-01-16", "confidence": 0.9, "document_id": "<id>", "quote": "<the exact words>"}`. The quote is copied from the Document's text, as short as still shows the value; the store refuses a quote the text does not hold.
- **A value several Documents state, or disagree on**: `{"outcome": "proposed", "confidence": 0.8, "readings": [{"value", "quote", "document_id", "dated"}, ...]}`, one reading per Document, `dated` the day the Document bears (its publication or update date) when it shows one. The store applies the tier rule: a higher Publisher tier wins (official > verified > unverified; the Entity's own sites are official); within a tier the most recent Document wins, and the older values are kept on the Gap; two official Documents of about the same date that contradict each other make the Gap wait for the user's answer.
- **A description**: `{"outcome": "proposed", "value": "<text>", "confidence": 0.8, "cited_ids": ["<id>", ...]}`.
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
