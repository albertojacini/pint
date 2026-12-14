# Prod is the source of truth, and every researched write is an Edit

Researched data (the Provisions an Entity has, and later what describes them) used to live in git as seed files, and nothing wrote it to production. We decided that the production database is the source of truth for this data, and that the only way to write it to a product table is an **Edit**: one proposed operation on one record, approved by the user and applied by the scripts in `tooling/scripts/gov-pipeline/`. Agents never compose SQL against product tables. Applied Edits are kept as the provenance of every row; the research behind them (Runs, Candidates, Mentions) lives in the `gov_pipeline_*` tables next to it. Git holds rules and code, not data. The Category tree counts as rules: it is how Pint describes governments, not a researched fact, so it is a file in git (`tooling/scripts/gov-pipeline/categories-tree.mjs`) that `pnpm gov-pipeline categories sync` writes to a database. See issue #16.

We chose this because the aim is a prod that agents keep in sync with reality, Entity after Entity. A file per Entity in git does not scale to that, cannot be worked on by several agents at once, and still left a second step, never built, to get the data into prod.

## Considered options

- **Data in git, prod loaded from it.** The inventory file plus a loader. Rejected: every correction becomes a commit and a deploy, and prod is only ever a copy that drifts.
- **Agents write product tables directly.** Rejected: no review, and no record of why a row says what it says.

## Consequences

- **Data is no longer reviewable in git.** There is no diff or pull request for a new Provision. Review happens on the list of pending Edits, and history is the Edits table.
- **Prod is not rebuildable from the repo.** Losing the database loses the data; it is covered by backups (`pnpm db:dump`, Supabase backups), not by re-running a seed.
- **Local development runs on a hand-written seed** that is fixtures, not reality. Nothing is dumped from prod into it.
- **Research needs a connection to prod**, since the support tables there are the working memory. The scripts target the local database unless called with `--prod`.
