## Project Overview

**Pint** (Public Interface) is a public policies platform with two main objectives:
1. **Reference Platform**: Provide up-to-date, UX-rich information about public administrations (cities, countries) and their policies
2. **Collaboration Platform**: Enable collaboration on political projects and policy development

## Project Structure

- **Database**: Migrations at `/supabase/migrations`
- **ORM**: Schema at `app/src/lib/db/schema/*.ts` (one file per area, re-exported by `schema.ts`; `inventory.ts`, `enrichment.ts` and `research.ts` are not: the app never touches those tables)
- **Database Seeding**: Scripts at `/tooling/scripts/seed/`, data at `tooling/scripts/seed/data/base/`
- **Researched data** (Provisions, Initiatives) reaches product tables only by applying approved Edits; Documents and record-to-Document links are written by the Inventory's store directly (`docs/adr/0001-prod-is-the-source-of-truth.md`).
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

### Prototyping: the lab

Storybook is the lab and nothing else: it reads stories only from `app/src/lab/`. All UI prototyping happens there, never in app routes, `components/` or loose files.

- **One design question = one kebab-case folder** in `app/src/lab/` (e.g. `lab/topic-overview/`), holding:
  - `data.ts`: by default derived from the snapshot (a selection, plus hand-written edge cases: empty, huge, odd); it may be wholly hand-written when the snapshot lacks the shape (the two migrated questions are).
  - `frame.tsx` (optional): the question's shared frame. Without one, use `LabFrame` from `lab/frame.tsx` (the app's page width, padding, fonts and tokens).
  - One file per variant, `<letter>-<kebab-name>.tsx` (e.g. `b-impact-map.tsx`), whose opening line is `export const idea = '…'`: one sentence stating its idea. A variant derives its own props from the data, and may use its own palette, type, motion and any graphics or animation library.
  - One `<question>.stories.tsx`.
  - Any other files the variants share (e.g. `shared.tsx` for helpers and small components).
- **Letter IDs are permanent**: never renamed or reused. A revision keeps its letter, a substantially different take gets a new one.
- **Stories**: title `Lab/<Question title>`. One story per variant, exported `<ID>_<PascalName>`, named with the literal `<ID> · <Name>` (Storybook reads names statically). The file lists its variants as `LabVariant`s (`{ id, name, idea, render }`, `idea` imported from the variant file) and builds each single story with `variantStory`: `export const B_ImpactMap: Story = { name: 'B · Impact map', ...variantStory(variants, 'B') }` (a question with its own frame passes it third). The idea shows on the question's Docs page and in the Compare views. Plus `Compare_Desktop` (`Compare · Desktop`) and `Compare_Phone` (`Compare · Phone`), built with `CompareDesktop` / `ComparePhone` from `lab/frame.tsx`. `ComparePhone` renders each variant in a phone-sized iframe, so breakpoints behave as on a phone.
- **Data**: variants draw from the Milano snapshot in `app/src/lab/fixtures/`, refreshed with `pnpm lab:snapshot` (local seeded DB; `--prod` reads prod, read-only). Committed, deterministic, domain-shaped.
- **Nothing outside `src/lab/` imports from it.** Lint enforces this.
- **Promote, then delete**: when a variant is chosen, rebuild it as a real presentation component in `components/<domain>/` (see Component Architecture) and delete the question folder. Git keeps the losing variants.
- **Agent loop**: build the variant, run `pnpm build-storybook` (from `app/`), check a screenshot of the variant in Storybook, then hand it over.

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
