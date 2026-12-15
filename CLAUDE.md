## Project Overview

**Pint** (Public Interface) is a public policies platform with two main objectives:
1. **Reference Platform**: Provide up-to-date, UX-rich information about public administrations (cities, countries) and their policies
2. **Collaboration Platform**: Enable collaboration on political projects and policy development

## Project Structure

- **Database**: Migrations at `/supabase/migrations`
- **ORM**: Schema at `app/src/lib/db/schema/*.ts` (one file per area, re-exported by `schema.ts`; `inventory.ts` and `research.ts` are not: the app never touches those tables)
- **Database Seeding**: Scripts at `/tooling/scripts/seed/`, data at `tooling/scripts/seed/data/base/`
- **Researched data** (Provisions, Initiatives) reaches product tables only by applying approved Edits (`docs/adr/0001-prod-is-the-source-of-truth.md`). Two pipelines write it until the old one is removed (#45):
  - **Inventory**: `pnpm inventory --help`, store at `tooling/scripts/inventory/`, run by the `inventory-sweep` skill. Its Edits: `pnpm research edits` (`tooling/scripts/research/`). Scoring against a gold file: `pnpm evaluation`.
  - **gov-pipeline** (old): `pnpm gov-pipeline --help`, `tooling/scripts/gov-pipeline/`, with Edits of its own.
  - Their tests (`pnpm test:inventory`, `test:research`, `test:gov-pipeline`) need the local database, seeded.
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
- **Stories**: Place `*.stories.tsx` alongside components. Storybook structure mirrors `/components`.

### Prototyping

All UI prototyping happens in Storybook, never in app routes or loose files.

- One design question = one experiments file next to the component it explores: `<component>-experiments.stories.tsx` (e.g. `provision-tiles-experiments.stories.tsx`). Throwaway: fake data, palette and variant components live inside it.
- Title: `<Domain>/<Component>/Experiments` (e.g. `Provisions/ProvisionTiles/Experiments`).
- Each variant has a permanent letter ID (A, B, …), never renamed or reused. Export `<ID>_<PascalName>`, story name `<ID> · <Name>` written as a literal (Storybook reads names statically).
- Variants render the same fake data through one shared page frame, so they differ only where they mean to. Side-by-side stories are named `Compare · <Axis>` (e.g. `Compare · Phone`, `Compare · Dark`).
- When a variant is chosen and built for real, delete the experiments file.

### Component Architecture

Each domain (`provisions`, `events`, `administrations`, ...) lives in `components/<domain>/` — all files flat, no subdirectories.

- **Presentation components** — Receive plain serializable props, render UI. Own display concerns (icon maps, label maps, layout). All can be displayed as Storybook stories.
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
