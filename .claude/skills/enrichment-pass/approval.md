# Approval: the user decides

The last step of a Pass of Enrichment (`GLOSSARY.md`, "Pipeline": Pass, Gap, Edit). It stands alone: everything it needs is in the store, and the user is the one who decides.

## Input

- The Pass id.
- The approval table: `pnpm -s enrichment pass approval <id>`. The Pass's pending Edits, least sure first, each with what it sets on which record and its warnings (a sibling that would look the same); the questions waiting for the user; the Gaps waiting for a Document; the Gaps no vocabulary fits, with what is missing; the Gaps not found. Relevance is apart from the other Edits, as a list ranked by level over the whole root: `*` marks a record whose level is pending, the others were judged before and are there to compare with. When the Pass proposes icons it writes their contact sheet, the proposed icons next to their siblings' at 16 and 40px drawn by the app's own component, and opens it in the browser; the path is printed. When it proposes Artifacts it does the same with their preview: each table as its page will show it, drawn by the same component, with the one it replaces. `--full` gives the same as JSON; `--no-open` writes them without opening them.

## Output

- Edits approved, rejected and applied: `pnpm -s research edits approve|reject <edit id>...`, `pnpm -s research edits approve --pass <id> --through <edit id>` (everything above a line), `pnpm -s research edits apply --pass <id>`.
- The ranked list: `pnpm -s enrichment relevance move --pass <id> --record <record id> --level <1 to 4> --by <user>` for each record the user moves, then `pnpm -s enrichment relevance approve --pass <id> --by <user>`.
- Right values the user gave: `pnpm -s enrichment gaps answer --gap <gap id> --by <user> --json '<value>'`, for a read field with `--documents <id,...>` and, when they bear a day, `--dated <YYYY-MM-DD>`.
- The Pass closed: `pnpm -s enrichment pass approve <id>`.

## Steps

1. **Show the table**, as the command prints it, and point the user to the contact sheet and to the preview of the Artifacts. Say in a line or two what the Pass filled, and what it left: no fit (what to add to the vocabulary, in a pull request), waiting, not found. Ask the questions it holds, one line each.
2. **Icons one leaf Category at a time.** On the contact sheet, take the leaf Categories in turn and ask for a decision on each one's icons together.
3. **Artifacts on their preview.** Each table there names its Edit: ask for a decision on each, by what the preview shows, not by the line in the table.
4. **Relevance as one list.** Show the ranked list, level by level, and ask whether the order is right, not whether each number is. Move each record the user names (`relevance move`), show the levels that changed, and approve the list when they agree (`relevance approve`): one Edit per record. A record with no `*` has no Gap in this Pass: when the user wants it moved, propose its Edit with `pnpm -s research edits propose` (`{"operation": "update", "target_id": "<record id>", "confidence": 1, "payload": {"relevance": <level>}}`), then approve and apply it by id.
5. **Wait for the user's answer.** "Approve everything above this line" is one answer: `edits approve --pass <id> --through <that Edit's id>`; it never takes in relevance. A list of rows is another.
6. **A rejected value** puts its Gap back to waiting for the user's answer, by itself. When the user gives the right value, record it with `gaps answer`: it becomes the Edit, proposed and approved by the user. When they give none, the Gap stays waiting, with the question. Targets are one Edit each: a rejected target puts the `targets` Gap back to waiting while the others stand; the answer lists the targets the Initiative should have, and those it already has are left as they are. Figures, Changes and Artifacts are one Edit each too, the first two shown with their quote and, when one corrects a Figure or a Change, what it was. Answer a rejected one only once the Pass's others of that Gap are applied, because an answer withdraws the pending ones: `[{label, value, unit, standing, day, quote}]` or `[{kind, date, description, quote}]`, or whole tables for `artifacts`, with `--documents`, or `[]` when nothing goes in its place, which settles the Gap.
7. **A famous delay whose first deadline no Document online states as a move**: when the user gives the original deadline of an Initiative, propose it as a Change of its own, against a Document that names it (`pnpm -s enrichment documents add` stores one the user supplies, for an open Gap; else one of the record's): `pnpm -s research edits propose` with `{"operation": "change", "target_id": "<record id>", "confidence": 1, "document_ids": ["<id>"], "payload": {"kind": "postponed", "date": "<the day it moved>", "old_value": "2015-04-30", "new_value": "<the deadline it moved to>", "quote": "<the exact words>"}}`. Then approve and apply it by id. The verdict counts from it.
8. **Apply** only what the user accepted: `edits apply --pass <id>`. Applied values are shown to citizens at once. A value that replaces a filled status, deadline, planned cost or end of a Provision also leaves its Change on the record's timeline, by itself.
9. **Close the Pass**: `pass approve <id>`. The store refuses while a Gap has no outcome or an Edit is pending or approved and not applied: settle each first.
10. **The report.** `pnpm -s enrichment pass report <id>` prints the Pass's story from its log; give it to the user.

## Rules

- Only the user approves. Every Edit applied was named or covered by their answer.
- A record that the user says is wrong in itself (not a Provision, a duplicate, the wrong Category) is not Enrichment's to change: tell the user it goes to a Sweep of the root.

## Done when

The Pass is approved and its report has been shown. For a request on the whole Entity, go on to the next root.
