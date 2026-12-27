## Project Overview

**Pint** (Public Interface) is a public policies platform with two main objectives:
1. **Reference Platform**: Provide up-to-date, UX-rich information about public administrations (cities, countries) and their policies
2. **Collaboration Platform**: Enable collaboration on political projects and policy development

## Project Structure

- **Database**: Migrations at `/supabase/migrations`
- **ORM**: Schema at `app/src/lib/db/schema/*.ts` (one file per area, re-exported by `schema.ts`; `inventory.ts`, `enrichment.ts` and `research.ts` are not: the app never touches those tables)
- **Database Seeding**: Scripts at `/tooling/scripts/seed/`, data at `tooling/scripts/seed/data/base/`
- **Researched data** (Provisions, Initiatives) reaches product tables only by applying approved Edits; Documents, record-to-Document links, check days and coverage are written by the pipelines' stores directly (`docs/adr/0001-prod-is-the-source-of-truth.md`).
  - **Inventory**: `pnpm inventory --help`, store at `tooling/scripts/inventory/`, run by the `inventory-sweep` skill. Scoring against a gold file: `pnpm evaluation`.
  - **Enrichment**: `pnpm enrichment --help`, store at `tooling/scripts/enrichment/`, run by the `enrichment-pass` skill. The fields it fills are `tooling/scripts/enrichment/fields.mjs`; the Provision icon vocabulary is `app/src/lib/icons/vocabulary.mjs` (grown only in a pull request). Scoring its read fields against a gold file: `pnpm evaluation enrichment`.
  - **Edits**: `pnpm research edits --help` (`tooling/scripts/research/`).
  - Their tests (`pnpm test:inventory`, `test:research`, `test:enrichment`) need the local database, seeded.
- **Category tree**: `tooling/scripts/categories/tree.mjs` is the tree. Change the file, then `pnpm categories sync` (dry run; `--commit` writes, `--prod` targets production). Never edit `tax_categories` rows directly. Its tests (`pnpm test:categories`) need the local database, seeded.

## Development Philosophy

IMPORTANT: This is an early stage project:
- Don't handle errors in general. Better to fail
- Feel free to break things, don't care about backward compatibility

## Database

- Create new migrations for schema changes (don't edit existing migrations)
- Schema documentation: Add inline comments in `app/src/lib/db/schema/*.ts` (not separate docs). Domain language goes in `GLOSSARY.md`; implementation details stay in the schema comments.
- Seed commands:
  - `pnpm db:seed` - Seed the database
  - `pnpm db:reset` - Reset and seed the database

## Documentation Policy

**CRITICAL**:
- Documentation files are allowed only in these places:
  - `README.md`, `CLAUDE.md`
  - `GLOSSARY.md`: domain language only, no implementation details
  - `docs/adr/NNNN-slug.md`: decisions that are hard to reverse, surprising, and a real trade-off
  - `docs/agents/*.md`: configuration for the agent skills
  - `docs/research/*.md`: research notes, one file per topic, citing sources
- Specs and plans are GitHub issues (see `docs/agents/issue-tracker.md`), not files in the repo
- NEVER create other documentation files (*.md, *.txt, or similar) unless explicitly requested by the user
- NEVER create README files for packages, modules, or features
- Otherwise, document with inline code comments and docstrings

## UI Development

- **Storybook**: `cd app && pnpm storybook`

### Storybook: components, lab, archive

Storybook has three groups: `Components/` (shipped components, stories beside them in `components/<domain>/`), `Lab/` (open design questions, `src/lab/<question>/`) and `Archive/` (closed ones, `src/lab/_archive/<date>-<question>/`, archived with `pnpm lab:archive`).

- All UI prototyping happens in the lab, never in app routes, `components/` or loose files. Prototyping, promoting a variant and archiving follow the `lab` skill.
- Nothing outside `src/lab/` imports from it; `src/fixtures/` (the Milano snapshot, `pnpm lab:snapshot`) is imported only by the lab and `*.stories.tsx`. Lint enforces both.

### Component Architecture

Each domain (`provisions`, `events`, `administrations`, ...) lives in `components/<domain>/` — all files flat, no subdirectories.

- **Presentation components** — Receive plain serializable props, render UI. Own display concerns (icon maps, label maps, layout).
- **Loaders** (`loaders.tsx`) — Optional. A single `loaders.tsx` file per domain containing all async server components that fetch data, transform it, and render presentation components. Only create a loader when there's real transformation or multi-query orchestration. For simple `getData() → <Component data={data} />`, just fetch in the page and pass props directly.

Naming: name components by their **role in the page** (e.g. `provisions-overview`, not `provision-landscape`).

Other component directories:
- `components/ui/` — shadcn/ui (standard library)
- `components/custom-ui/` — Custom Pint primitives (Box, Section, Tags, etc.)

## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues (albertojacini/pint) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
