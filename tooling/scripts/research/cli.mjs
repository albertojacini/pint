#!/usr/bin/env node
/**
 * Command line for Edits: `pnpm research <command>`. A thin shell over
 * edits.mjs; `--help` prints the text below.
 */

import { run } from '../db/command-line.mjs'
import { proposeEdits, pendingEdits, decideEdits, approveThrough, applyEdits } from './edits.mjs'
// The pipelines whose Edits the user decides here, so each reacts to a rejection (onEditRejected).
import '../enrichment/store.mjs'

export const HELP = `pnpm research <command> [options]

Edits: the only way researched data is written to the tables Pint shows. A
pipeline proposes them, the user approves or rejects them, and they are
applied here. Vocabulary: GLOSSARY.md, "Pipeline".

Results are printed as JSON on stdout; the target database is printed on
stderr before anything runs.

Commands

  edits propose [--sweep <id> | --pass <id>]                    (JSON input)
      Propose Edits. Each is checked before it is stored; one bad Edit stores
      none. They are applied in the order given. Input: an array of
        { "operation", "candidate_id"?, "target_id"?, "merge_source_id"?,
          "gap_id"?, "confidence", "payload"?, "document_ids"?, "dated"? }
      operation:
        create   the record of a Candidate (candidate_id) judged a Provision
                 or an Initiative, which has none yet and no create waiting.
                 The row starts from the Candidate (Entity, title, slug = key,
                 its other names, tagline, Category, parent's record; status and first-named
                 day only when read). Applied, the record is linked to the
                 Documents its Candidate's Mentions are in.
        update   set title, other_names (the whole list), tagline, category_id (id, key or title) or
                 relevance (1 to 4) on a record; on a Provision also parent_id (a Provision of the
                 Entity) or icon (a spec from the icon vocabulary, checked:
                 \`pnpm enrichment icons vocabulary\`; a sibling that would
                 look the same gives a warning), description, starts_on,
                 ends_on; on an Initiative description, started_on,
                 target_on, ended_on, first_named_on (applied, it sets the
                 Administration in office that day; refused when none is),
                 planned_cost, actual_cost (whole units) and currency (EUR).
                 A field on the wrong kind of record is refused. A new
                 parent is also set on the record's Candidates (parent_key).
        status   set only the status of a record: payload { "status" }. The
                 thing ended or was dropped in the world; the record stays.
        merge    two records found to be one: merge_source_id goes, and
                 everything that pointed at it points at the record kept.
        remove   delete a record that was never right. Refused while a
                 Candidate of it is not re-recorded with a rejecting Verdict
                 (neither, other-entity), which it keeps.
        target   one target of an Initiative (target_id): payload
                 { "provision_id", "effect" }, effect creates, changes or
                 ends adds the target or changes its effect; null removes
                 it. The Provision may be another Entity's.
        figure   one Figure of a record: payload { "label" (at most 5 words),
                 "value" (a number), "unit", "standing" (intended | observed),
                 "day" (YYYY-MM-DD: as of, for observed; due, for intended,
                 optional), "position"? (0 is shown first), "quote" }, the
                 quote being in the first of document_ids. With "figure_id" it
                 corrects that Figure, giving only what changes;
                 { "figure_id", "position" } moves its label, and
                 { "figure_id", "value": null } removes it, with no Document.
                 One Figure per label, standing and day: a newer one is added,
                 and the older stays. One label has one unit.
        change   one Change of a record, a dated point of its timeline: payload
                 { "kind", "date" (YYYY-MM-DD), "description" (one line),
                 "type"? (actual | planned; default actual), "field"?,
                 "old_value"?, "new_value"?, "initiative_id"? (the one that
                 produced it), "seen"? (true when the date is only the day
                 Pint saw it), "quote" }, the quote being in the first of
                 document_ids. kind:
                   step       a step of an effort (approval, funds, tender);
                   parameter  a term of a Provision that moved: "field" names
                              it, with its values as citizens read them;
                   postponed  a deadline that moved, and
                   cost       a planned cost that moved, on an Initiative:
                              both values, as days or whole units, as text,
                              and no description needed;
                   status     a status, or a Provision's ends_on, that moved;
                   other      the rest.
                 A date of the record itself (first named, started, target,
                 ended) is never a Change. The first deadline of an old
                 Initiative is supplied by hand as a postponed Change with
                 the old value. With "change_id" it corrects that Change,
                 giving only what changes; { "change_id", "kind": null }
                 removes it, with no Document. Refused when the record has
                 the same kind, day and values already.
        artifact one Artifact of a record, one table: payload { "title",
                 "description"?, "type" (series | breakdown | table), "content",
                 "as_of" (YYYY-MM-DD, the day the data is as of), "note" (how
                 the table was built from its Documents) }. "content" is
                 { "columns": [{ "key", "label", "unit"? }],
                   "rows": [{ <key>: number | text | null }] }: every row has
                 every column, null where the Documents say nothing; a column
                 with a unit holds numbers; at most 200 rows by 12 columns. A
                 series has a column "period" (2024, 2024-Q1, 2024-01 or
                 2024-01-31, one kind, in order). With "artifact_id" it
                 replaces that Artifact's content, given whole with "as_of"
                 and "note"; { "artifact_id", "content": null } removes it,
                 with no Document. One Artifact per title. document_ids:
                 every Document the table is built from.
      update, status, merge, remove, target, figure, change, artifact: the record is target_id, or the record of
        candidate_id. Each refuses a record that does not exist, when proposed
        and when applied.
      document_ids: the Documents that show the change; required on update,
        status, target, figure, change and artifact, except an update that sets only icon
        or relevance, a target, a Figure, a Change or an Artifact removed, and a Figure moved. Applied, they
        become sources of the record.
      dated: the day the Document bears (YYYY-MM-DD), when it bears one.
        Applying an Edit that replaces a filled status, target_on,
        planned_cost or a Provision's ends_on also writes the Change that
        records it, dated by that day, else by the day of fetching.
      Enrichment proposes its Edits through \`pnpm enrichment gaps record\`,
        which sets --pass and gap_id.
      An Edit giving an Initiative status announced needs a Mention of it
        from a Document published outside the Entity's own sites.
      confidence: 0 to 1, how sure you are.
      payload: column -> value. On a create, only title, tagline or
        category_id, set over what comes from the Candidate: status and
        first-named day come from the Candidate alone.

  edits pending [--sweep <id> | --pass <id>]
      Pending Edits for approval, least sure first, each with its Candidate.

  edits approve <edit id>... | --sweep <id> | --pass <id>
  edits reject  <edit id>... | --sweep <id> | --pass <id>
      Decide pending Edits: the ones named, or all pending Edits of a Sweep
      or a Pass. A rejected Edit of a Pass puts its Gap back to waiting for
      the user's answer.

  edits approve (--sweep <id> | --pass <id>) --through <edit id>
      "Approve everything above this line": the pending Edits in the
      approval table's order (least sure first, then as proposed), up to and
      including that Edit. The ones below stay pending, and so do relevance
      Edits, approved on their own list (\`pnpm enrichment relevance approve\`).

  edits apply <edit id>... | --sweep <id> | --pass <id>
      Write approved Edits to the tables Pint shows, one transaction each, in
      the order they were proposed. Only approved Edits are written, so
      applying again writes nothing.

Options

  --prod          Target production, read from .env.prod. Default: the local
                  database, or DATABASE_URL.
  --json <json>   JSON input inline.
  --file <path>   JSON input from a file. With neither, it is read from stdin.
  --by <name>     Who is proposing or deciding. Default: $USER.
  --help          Print this.
`

const named = ({ values, positionals }) => (positionals.length ? { ids: positionals } : { sweepId: values.sweep, passId: values.pass })

const commands = {
  'edits propose': (db, { values, input, by }) => proposeEdits(db, { by, sweepId: values.sweep, passId: values.pass, edits: input() }),
  'edits pending': (db, { values }) => pendingEdits(db, { sweepId: values.sweep, passId: values.pass }),
  'edits approve': (db, args) =>
    args.values.through
      ? approveThrough(db, { sweepId: args.values.sweep, passId: args.values.pass, editId: args.values.through, by: args.by })
      : decideEdits(db, { ...named(args), decision: 'approved', by: args.by }),
  'edits reject': (db, args) => decideEdits(db, { ...named(args), decision: 'rejected', by: args.by }),
  'edits apply': (db, args) => applyEdits(db, named(args)),
}

await run({ argv: process.argv.slice(2), help: HELP, options: { sweep: { type: 'string' }, pass: { type: 'string' }, through: { type: 'string' } }, commands })
