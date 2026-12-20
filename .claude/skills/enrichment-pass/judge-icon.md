# Judge: a Provision's icon

A step of a Pass of Enrichment (`GLOSSARY.md`, "Pipeline": Pass, Gap). The icon is a *judged* field: chosen by Pint's rules, from a closed vocabulary, never read in a Document. It stands alone: everything it needs is in the store and in the vocabulary.

## Input

- The Pass id.
- The open icon Gaps: `pnpm -s enrichment gaps list --pass <id> --outcome open`, each with its record (title, Category) and its id.
- The vocabulary: `pnpm -s enrichment icons vocabulary` (glyphs with their meaning, badges with theirs, logos, the text lengths). Its source is `app/src/lib/icons/vocabulary.mjs`.
- The precedent of each record: `pnpm -s enrichment icons precedent --provision <record id>`, the icons already used for the same Idea or the same leaf Category in any Entity.
- The siblings of each record: the other Provisions of the Entity in the same leaf Category (all of a leaf Category's Gaps are judged together, and `pass report` lists them).

## Output

One outcome per Gap, through `pnpm -s enrichment gaps record --gap <gap id> --json '<outcome>'`:

- proposed: `{ "outcome": "proposed", "value": <icon spec>, "confidence": 0.0-1.0 }`. The spec is `{ "logo": "<key>" }` or `{ "mark": { "glyph": "<Name>" } | { "text": "<short name>" }, "badge"?: <a badge's mark>, "tone"?: "#rrggbb" }`. The store checks it against the vocabulary and proposes the Edit; it prints warnings when a sibling would look the same.
- no fit: `{ "outcome": "no-fit", "reason": "<the missing vocabulary entry, described>" }`, e.g. "No glyph for a cable car: a Lucide-style cable car cabin on a wire".
- waiting: `{ "outcome": "waiting", "waiting_for": "answer", "waiting_on": "<the question>" }`, when only the user can say (is this the thing's own logo?).

## Steps

Work one leaf Category at a time, its Gaps and its siblings in view.

1. **Precedent first.** Read the precedent of each record. Reuse the icon used for the same Idea, else the one most used for the same leaf Category in other Entities, unless a local brand applies (step 2). This is how a ZTL in Roma looks like the one in Milano.
2. **Logo.** The thing has its own entry in the vocabulary's logos (the metro, a metro line, ATM's network) → `{ "logo": "<key>" }`, whole: no badge, no tone. Never fetch, draw or describe a new logo here: a brand with no entry is a no fit naming the logo.
3. **Short name.** Citizens know the thing by a short name (`M1`, `ZTL`, `30`, `IMU`) → `{ "mark": { "text": "..." } }`: at most 3 characters, 4 for a tax acronym (TARI) under Taxes and Fees. A metro line known by its color takes it as `tone`.
4. **Glyph.** Otherwise the glyph of the concrete thing or of the person served, from the glyphs' meanings: a bus for a bus network, a pram for family parking, never an abstraction (no gears, sparkles, checkmarks as the mark).
5. **Badge.** Only when a sibling would otherwise look the same (same mark, no badge): add the badge whose fixed meaning tells them apart. A badge never decorates an icon that is already unique among its siblings. When the store warns of a sibling that looks the same, record the Gap again with the badge: the new value replaces the pending one.
6. **No fit.** When neither a logo, a short name nor a glyph fits without stretching its meaning, record no fit and describe the missing entry precisely enough to draw it. Never pick a glyph whose meaning does not cover the thing.
7. **Confidence**: 0.9 for a precedent or a logo reused as is, 0.7 for a clear glyph, 0.5 or less when two glyphs could do. The approval table lists the least sure first.

## Rules

- The vocabulary grows only in a pull request, checked by eye (`app/src/lib/icons/vocabulary.mjs`, logos in `app/public/icons/logos/`). The Pass never adds to it: it describes what is missing in a no-fit Gap.
- No color is set: the tile takes the root Category's. `tone` only for a thing citizens know by its own color.
- Initiatives get no icon.

## Done when

`gaps list --pass <id> --outcome open` lists no icon Gap. Go to [approval.md](approval.md).
