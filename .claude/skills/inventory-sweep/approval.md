# Approval: the user decides

The last step of a Sweep of the Inventory (`GLOSSARY.md`, "Pipeline": Verdict, Edit). It stands alone: everything it needs is in the store, and the user is the one who decides.

## Input

- The Sweep id.
- The approval table: `pnpm -s inventory sweep approval <id>`. Every Verdict the Sweep gave, rejections included; its pending Edits, least sure first; the questions waiting for the user; the count of open Candidates under the root by what they wait for. `--full` gives the same as JSON, with each Edit's id and Candidate.

## Output

- Edits approved, rejected and applied: `pnpm -s research edits approve|reject <edit id>...`, `pnpm -s research edits apply --sweep <id>`.
- Candidates re-recorded where the user corrected them (`pnpm -s inventory candidates record`).
- The Sweep closed: `pnpm -s inventory sweep approve <id>`.

## Steps

1. **Show the table**, as the command prints it, with the least sure rows first. Say in a line or two what the Sweep found and anything it could not reach (entries left unavailable). Ask the questions it holds, one line each.
2. **Wait for the user's answer.** "Approve everything above this line" is one answer; so is a list of rows.
3. **Corrections go back through Resolve** ([resolve.md](resolve.md)): an overturned Verdict, a refused create (ask why when the answer does not say), a merge, a split, a new title. Re-record the Candidate with its new Verdict and the user's reason, `edits reject` the Edit it replaces, propose the new one, and show the table again. An answered question is the same: re-record the Candidate with what the answer settles.
4. **A rule revealed.** When a correction shows a rule the glossary lacks or states wrongly, propose the line for `GLOSSARY.md` (or the schema comment), quoted, and edit it only on the user's word.
5. **Approve and apply** only what the user accepted: `edits approve` the accepted Edits by id, `edits reject` the refused ones, then `edits apply --sweep <id>`. Applied records are shown to citizens at once, linked to their Documents.
6. **Close the Sweep**: `sweep approve <id>`. The store refuses while a Checklist entry has no outcome, or an Edit is pending or approved and not applied: decide and apply each first. An apply the store refuses (a field it does not take) goes back through Resolve in a new Sweep of the same root.
7. **The report.** `pnpm -s inventory sweep report <id>` prints the Sweep's story from its log; give it to the user.

## Rules

- Only the user approves. Every Edit applied was named or covered by their answer; an Edit they did not decide stays pending and keeps the Sweep open.
- A Candidate is never deleted. Removing a thing is a Verdict changed with a reason.
- Open Candidates stay open. A Candidate waiting for a Document or an answer the user has not given is counted, not forced to a Verdict.

## Done when

The Sweep is approved and its report has been shown. For a request on the whole Entity, go on to the next root.
