# Approval: the user decides

The last step of a Pass of Enrichment (`GLOSSARY.md`, "Pipeline": Pass, Gap, Edit). It stands alone: everything it needs is in the store, and the user is the one who decides.

## Input

- The Pass id.
- The approval table: `pnpm -s enrichment pass approval <id>`. The Pass's pending Edits, least sure first, each with what it sets on which record and its warnings (a sibling that would look the same); the questions waiting for the user; the Gaps waiting for a Document; the Gaps no vocabulary fits, with what is missing; the Gaps not found. When the Pass proposes icons it writes their contact sheet, the proposed icons next to their siblings' at 16 and 40px drawn by the app's own component, and opens it in the browser; the path is printed. `--full` gives the same as JSON; `--no-open` writes the sheet without opening it.

## Output

- Edits approved, rejected and applied: `pnpm -s research edits approve|reject <edit id>...`, `pnpm -s research edits approve --pass <id> --through <edit id>` (everything above a line), `pnpm -s research edits apply --pass <id>`.
- Right values the user gave: `pnpm -s enrichment gaps answer --gap <gap id> --by <user> --json '<value>'`.
- The Pass closed: `pnpm -s enrichment pass approve <id>`.

## Steps

1. **Show the table**, as the command prints it, and point the user to the contact sheet. Say in a line or two what the Pass filled, and what it left: no fit (what to add to the vocabulary, in a pull request), waiting, not found. Ask the questions it holds, one line each.
2. **Icons one leaf Category at a time.** On the contact sheet, take the leaf Categories in turn and ask for a decision on each one's icons together.
3. **Wait for the user's answer.** "Approve everything above this line" is one answer: `edits approve --pass <id> --through <that Edit's id>`. A list of rows is another.
4. **A rejected value** puts its Gap back to waiting for the user's answer, by itself. When the user gives the right value, record it with `gaps answer`: it becomes the Edit, proposed and approved by the user. When they give none, the Gap stays waiting, with the question. Targets are one Edit each: a rejected target puts the `targets` Gap back to waiting while the others stand; the answer lists the targets the Initiative should have, and those it already has are left as they are.
5. **Apply** only what the user accepted: `edits apply --pass <id>`. Applied values are shown to citizens at once.
6. **Close the Pass**: `pass approve <id>`. The store refuses while a Gap has no outcome or an Edit is pending or approved and not applied: settle each first.
7. **The report.** `pnpm -s enrichment pass report <id>` prints the Pass's story from its log; give it to the user.

## Rules

- Only the user approves. Every Edit applied was named or covered by their answer.
- A record that the user says is wrong in itself (not a Provision, a duplicate, the wrong Category) is not Enrichment's to change: tell the user it goes to a Sweep of the root.

## Done when

The Pass is approved and its report has been shown. For a request on the whole Entity, go on to the next root.
