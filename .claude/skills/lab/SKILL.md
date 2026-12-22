---
name: lab
description: Prototype UI in Storybook's lab - start a design question (new, or from a shipped component), build and revise its variants, then close it by promoting the winner to components/ or dropping it, and archive it. Use when the user wants to explore, prototype or compare UI designs, try variants of a component, promote a lab variant, or archive a lab question.
argument-hint: start <question> | iterate <question> | close <question>
---

Storybook has three groups, each a place in `app/src/`:

- `Components/…`: shipped components, their stories beside them (`components/<domain>/<name>.stories.tsx`).
- `Lab/…`: open design questions, `lab/<question>/`.
- `Archive/…`: closed questions, `lab/_archive/<YYYY-MM-DD>-<question>/`, still rendered. One that stops compiling is deleted (git keeps it).

Imports: nothing outside `lab/` imports from it; `fixtures/` (the Milano snapshot, refreshed with `pnpm lab:snapshot`, `--prod` reads prod read-only) is imported only by `lab/` and `*.stories.tsx`. The lab may import from `components/`. Lint enforces all of this.

## A question's folder

One design question = one kebab-case folder in `app/src/lab/`, holding:

- `data.ts`: derived from `@/fixtures/comune-di-milano.json` (a selection, plus hand-written edge cases: empty, huge, odd), or wholly hand-written when the snapshot lacks the shape. Say in its header comment what is invented.
- `frame.tsx` (optional): the question's frame. Without one, use `LabFrame` from `lab/frame.tsx` (the app's page width, padding, fonts and tokens).
- One file per variant, `<letter>-<kebab-name>.tsx`, whose opening line is `export const idea = '…'`: one sentence stating its idea. A variant derives its own props from the data, and may use its own palette, type, motion and any graphics or animation library.
- `<question>.stories.tsx`, and any files the variants share (`shared.tsx`).

Letter IDs are permanent: never renamed or reused. A revision keeps its letter; a substantially different take gets a new one.

Stories: title `Lab/<Question title>`. The file lists its variants as `LabVariant`s (`{ id, name, idea, render }`, `idea` imported from the variant file). One story per variant, exported `<ID>_<PascalName>` and named with the literal `<ID> · <Name>`: `export const B_ImpactMap: Story = { name: 'B · Impact map', ...variantStory(variants, 'B') }` (a question with its own frame passes it third). Then `Compare_Desktop` (`Compare · Desktop`) and `Compare_Phone` (`Compare · Phone`), built with `CompareDesktop` / `ComparePhone` from `lab/frame.tsx`. See `lab/_archive/*-provisions-section/` for a complete one.

## start

1. Name the question in a few words (`topic-overview`, not `new-cards`) and create its folder and `data.ts`.
2. Reworking a shipped component? Variant A imports it unchanged from `components/` and renders it with props built from `data.ts`: the baseline, always what ships. Each new variant starts as a copy of that component in the folder, edited freely.
3. Continue with iterate.

## iterate

1. Write or revise variants. Use the `frontend-design` skill for their look.
2. From `app/`: `pnpm build-storybook`. Serve `storybook-static/`, screenshot the new variants (single story and `Compare · Phone`), fix what looks wrong.
3. Hand over: the letters, each one's idea, and what to compare.

## close

The user picks a winner, or drops the question.

Promote (skip when dropping):

1. Rebuild the variant as a presentation component in `components/<domain>/` (see Component Architecture in `CLAUDE.md`): plain serializable props, real data through the page or a loader, no lab code.
2. Write `components/<domain>/<name>.stories.tsx`, title `Components/<Domain>/<Name>`: a story from the snapshot plus the question's edge cases (empty, huge, odd), each its own story, built as the component's props. `components/provisions/provisions-section.stories.tsx` is the model.
3. Wire it into the page, replacing what it supersedes.

Then archive: `pnpm lab:archive <question>` (moves the folder to `_archive/<today>-<question>/`, retitles it `Archive/<date> · …`, fixes its relative imports), then `pnpm build-storybook` from `app/`.
