# Prod is the source of truth, and every researched claim is an Edit

Researched data (the Provisions and Initiatives an Entity has, and later what describes them) used to live in git as seed files, and nothing wrote it to production. We decided that the production database is the source of truth for this data, and that the only way to write a claim to a product table is an **Edit**: one proposed operation on one record, approved by the user and applied with `pnpm research edits` (`tooling/scripts/research/`). Agents never compose SQL against product tables. Applied Edits (`research_edits`) are kept as the provenance of every row; the research behind them (Sweeps, Checklists, Mentions, Candidates) lives in the Inventory's `inventory_*` tables next to it, written only by its store (`pnpm inventory`, `tooling/scripts/inventory/`). See issues #16 and #33.

Evidence is not a claim. **Documents** (`sou_documents`, a snapshot of one address) and the links from a record to the Documents it was found in (`gov_record_documents`) are written by the store directly, not through Edits: a Document is what a page said on a day, and a link says only that a record was found there. Neither asserts anything about the world that the user would have to approve. Nor does the day Pint last checked a record (`checked_on`), which the Enrichment store sets when a Pass is approved, or the days an Entity's root Category was last swept and last described (`gov_coverage`), which each pipeline's store sets when its Sweep or Pass is approved.

Git holds rules and code, not data. The Category tree counts as rules: it is how Pint describes governments, not a researched fact, so it is a file in git (`tooling/scripts/categories/tree.mjs`) that `pnpm categories sync` writes to a database.

We chose this because the aim is a prod that agents keep in sync with reality, Entity after Entity. A file per Entity in git does not scale to that, cannot be worked on by several agents at once, and still left a second step, never built, to get the data into prod.

## Considered options

- **Data in git, prod loaded from it.** The inventory file plus a loader. Rejected: every correction becomes a commit and a deploy, and prod is only ever a copy that drifts.
- **Agents write product tables directly.** Rejected: no review, and no record of why a row says what it says.
- **Documents and record-to-Document links through Edits too.** Rejected: they claim nothing, a Sweep produces hundreds of them, and approving each would bury the Edits that do need the user's word.

## Consequences

- **Data is no longer reviewable in git.** There is no diff or pull request for a new Provision. Review happens on a Sweep's approval table, and history is the Edits table and the Sweep log.
- **Prod is not rebuildable from the repo.** Losing the database loses the data; it is covered by backups (`pnpm db:dump`, Supabase backups), not by re-running a seed.
- **Local development runs on a hand-written seed** that is fixtures, not reality. Nothing is dumped from prod into it.
- **Research needs a connection to prod**, since the Inventory's tables there are the working memory. The scripts target the local database unless called with `--prod`.
