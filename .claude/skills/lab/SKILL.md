---
name: lab
description: Prototype UI in Storybook's lab - start a design question (new, or from a shipped component), build and revise its variants, then close it by promoting the winner to components/ or dropping it, and archive it. Use when the user wants to explore, prototype or compare UI designs, try variants of a component, promote a lab variant, or archive a lab question.
argument-hint: start <question>, <style of the first proposal> | iterate <question> | close <question>
---

Storybook has three groups, each a place in `app/src/`:

- `Components/…`: shipped components, their stories beside them (`components/<domain>/<name>.stories.tsx`).
- `Lab/…`: open design questions, `lab/<question>/`.
- `Archive/…`: closed questions, `lab/_archive/<YYYY-MM-DD>-<question>/`, still rendered. One that stops compiling is deleted (git keeps it).

Imports: nothing outside `lab/` imports from it; `fixtures/` (the Milano snapshot, refreshed with `pnpm lab:snapshot`, `--prod` reads prod read-only) is imported only by `lab/` and `*.stories.tsx`. The lab may import from `components/`. Lint enforces all of this.

## Where to open it

Usually this runs in a separate worktree, and its stories exist only there. On every invocation, tell the user up front, and again at each handover, where to open Storybook. Give both, filled in, never as placeholders:

- the command, with the absolute path of the current checkout: `cd <checkout>/app && pnpm storybook`
- the link to the story: `http://localhost:6006/?path=/story/lab-<question>--<story>` (a new question's link comes with its handover, once the story exists)

Every checkout uses port 6006. Check what holds it (`lsof -nP -iTCP:6006 -sTCP:LISTEN`, then `lsof -a -p <pid> -d cwd`): if it is this checkout, say it is already running and give only the link; if it is another one, give `pnpm storybook -p <free port>` and that port in the link.

## A question's folder

One design question = one kebab-case folder in `app/src/lab/`, holding:

- `data.ts`: derived from `@/fixtures/comune-di-milano.json` (a selection, plus hand-written edge cases: empty, huge, odd), or wholly hand-written when the snapshot lacks the shape. Say in its header comment what is invented.
- `frame.tsx` (optional): the question's frame. Without one, use `LabFrame` from `lab/frame.tsx` (the app's page width, padding, fonts and tokens).
- One file per variant, `<letter>-<kebab-name>.tsx`, whose opening line is `export const idea = '…'`: one sentence stating its idea. A variant derives its own props from the data, and may use its own palette, type, motion and any graphics or animation library.
- `<question>.stories.tsx`, and any files the variants share (`shared.tsx`).

Letter IDs are permanent: never renamed or reused. A revision keeps its letter; a substantially different take gets a new one.

Stories: title `Lab/<Question title>`. The file lists its variants as `LabVariant`s (`{ id, name, idea, render }`, `idea` imported from the variant file). One story per variant, exported `<ID>_<PascalName>` and named with the literal `<ID> · <Name>`: `export const B_ImpactMap: Story = { name: 'B · Impact map', ...variantStory(variants, 'B') }` (a question with its own frame passes it third). Then `Compare_Desktop` (`Compare · Desktop`) and `Compare_Phone` (`Compare · Phone`), built with `CompareDesktop` / `ComparePhone` from `lab/frame.tsx`. See `lab/_archive/*-provisions-section/` for a complete one.

## start

The user must describe the style of the first proposal (its look, its layout, or a reference to follow). **Without a description, stop**: create nothing, propose nothing, don't pick one yourself; ask for it and wait. Naming the question or the page to work on is not a description.

1. Name the question in a few words (`topic-overview`, not `new-cards`) and create its folder and `data.ts`.
2. Reworking a shipped component? Variant A imports it unchanged from `components/` and renders it with props built from `data.ts`: the baseline, always what ships. The proposal starts as a copy of that component in the folder, edited freely.
3. Build **one** simple proposal, following the user's description, then continue with iterate. The baseline doesn't count as a proposal.

## iterate

1. Write or revise the variants the user asked for, and no others: further ideas are offered in words. Use the `frontend-design` skill for their look.
2. From `app/`: `pnpm build-storybook`. Serve `storybook-static/`, screenshot the new variants (single story and `Compare · Phone`), fix what looks wrong.
3. Hand over: the letters, each one's idea, what to compare, and where to open it.

## close

The user picks a winner, or drops the question.

Promote (skip when dropping):

1. Rebuild the variant as a presentation component in `components/<domain>/` (see Component Architecture in `CLAUDE.md`): plain serializable props, real data through the page or a loader, no lab code.
2. Write `components/<domain>/<name>.stories.tsx`, title `Components/<Domain>/<Name>`: a story from the snapshot plus the question's edge cases (empty, huge, odd), each its own story, built as the component's props. `components/provisions/provisions-section.stories.tsx` is the model.
3. Wire it into the page, replacing what it supersedes.

Then archive: `pnpm lab:archive <question>` (moves the folder to `_archive/<today>-<question>/`, retitles it `Archive/<date> · …`, fixes its relative imports), then `pnpm build-storybook` from `app/`.
