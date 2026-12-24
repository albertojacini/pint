# Approval: the user decides

The last step of a Sweep of the Inventory (`GLOSSARY.md`, "Pipeline": Verdict, Edit). It stands alone: everything it needs is in the store, and the user is the one who decides.

## Input

- The Sweep id.
- The approval table: `pnpm -s inventory sweep approval <id>`. What changed since the last Sweep of the Entity and root (places, Documents new and changed, addresses not collected again, Candidates recorded and changed, the Sweep's Edits); every Verdict the Sweep gave, rejections included; its pending Edits, least sure first, each saying what it does to which record; the root's Provisions as a tree, as they would stand with those Edits applied, with how many have no parent in each sub-area; the records no current Document names ("no longer seen"); the questions waiting for the user; the count of open Candidates under the root by what they wait for. `--full` gives the same as JSON, with each Edit's id and Candidate.

## Output

- Edits approved, rejected and applied: `pnpm -s research edits approve|reject <edit id>...`, `pnpm -s research edits approve --sweep <id> --through <edit id>` (everything above a line), `pnpm -s research edits apply --sweep <id>`.
- Candidates re-recorded where the user corrected them (`pnpm -s inventory candidates record`).
- The Sweep closed: `pnpm -s inventory sweep approve <id>`.

## Steps

1. **Show the table**, as the command prints it, with the least sure rows first. Say in a line or two what the Sweep found and anything it could not reach (entries left unavailable). In a repeated Sweep, lead with what changed since the last one; when nothing did, say so, and that there is nothing to decide. Ask the questions it holds, one line each.
   **The tree** is what citizens will see. Point out the sub-areas where most Provisions have no parent, and say for each whether the parent question was asked and found nothing or a Document is missing. It is never a reason to make up a parent: a correction the user gives there goes back through Resolve (step 3).
   **No longer seen** records are shown for the user to know, with no Edit: a page that stopped naming a thing proves nothing. When the user knows the thing ended or was never right, that is a correction (step 3): a status or a remove Edit, resting on a Document that says so, or on the user's word recorded in the Candidate's reason.
2. **Wait for the user's answer.** "Approve everything above this line" is one answer: the line is the last pending Edit they accept, and `edits approve --sweep <id> --through <that Edit's id>` approves it and every pending Edit listed above it, in the table's order (least sure first), leaving those below pending. A list of rows is another answer.
3. **Corrections go back through Resolve** ([resolve.md](resolve.md)): an overturned Verdict, a refused create (ask why when the answer does not say), a merge, a split, a new title, a status. Re-record the Candidate with its new Verdict, the user's reason and `"reopen": { "user": "<what the user said>" }` (the store refuses a changed Verdict without it), `edits reject` the Edit it replaces, propose the new one (step 9 of resolve.md for update, status, merge and remove), and show the table again. A refused create always re-records the Candidate: with the Verdict the user gave, or waiting for the answer the user has not given; the store will not close the Sweep on a Candidate judged a Provision or an Initiative with no record and nothing it waits for, which a later Sweep would propose again. An answered question is the same: re-record the Candidate with what the answer settles. A source that is not about the record is not a Verdict: `pnpm -s inventory candidates detach --sweep <id> --key <key> --document <id> --reason <why>` takes it off, on an approved Sweep too.
4. **A rule revealed.** When a correction shows a rule the glossary lacks or states wrongly, propose the line for `GLOSSARY.md` (or the schema comment), quoted, and edit it only on the user's word.
5. **Approve and apply** only what the user accepted: `edits approve` the accepted Edits by id (or `--sweep <id> --through <edit id>` for a line), `edits reject` the refused ones, then `edits apply --sweep <id>`. Applied records are shown to citizens at once, linked to their Documents.
6. **Close the Sweep**: `sweep approve <id>`. The store refuses while a Checklist entry has no outcome, an Edit is pending or approved and not applied, or an accepted Candidate of the Sweep has no record and waits for nothing: settle each first. An apply the store refuses (a field it does not take) goes back through Resolve in a new Sweep of the same root.
7. **The report.** `pnpm -s inventory sweep report <id>` prints the Sweep's story from its log; give it to the user.

## Rules

- Only the user approves. Every Edit applied was named or covered by their answer; an Edit they did not decide stays pending and keeps the Sweep open.
- A Candidate is never deleted. Removing a record is a Verdict changed with a reason, then a remove Edit; the Candidate keeps the rejecting Verdict.
- Open Candidates stay open. A Candidate waiting for a Document or an answer the user has not given is counted, not forced to a Verdict.

## Done when

The Sweep is approved and its report has been shown. For a request on the whole Entity, go on to the next root.
