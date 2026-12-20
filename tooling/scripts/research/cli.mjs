#!/usr/bin/env node
/**
 * Command line for Edits: `pnpm research <command>`. A thin shell over
 * edits.mjs; `--help` prints the text below.
 */

import { run } from '../db/command-line.mjs'
import { proposeEdits, pendingEdits, decideEdits, approveThrough, applyEdits } from './edits.mjs'

export const HELP = `pnpm research <command> [options]

Edits: the only way researched data is written to the tables Pint shows. A
pipeline proposes them, the user approves or rejects them, and they are
applied here. Vocabulary: GLOSSARY.md, "Pipeline".

Results are printed as JSON on stdout; the target database is printed on
stderr before anything runs.

Commands

  edits propose [--sweep <id>]                                  (JSON input)
      Propose Edits. Each is checked before it is stored; one bad Edit stores
      none. They are applied in the order given. Input: an array of
        { "operation", "candidate_id"?, "target_id"?, "merge_source_id"?,
          "confidence", "payload"?, "document_ids"? }
      operation:
        create   the record of a Candidate (candidate_id) judged a Provision
                 or an Initiative, which has none yet and no create waiting.
                 The row starts from the Candidate (Entity, title, slug = key,
                 tagline, Category, parent's record; status and first-named
                 day only when read). Applied, the record is linked to the
                 Documents its Candidate's Mentions are in.
        update   set title, tagline, category_id (id, key or title) or
                 parent_id (a Provision of the Entity) on a record. A new
                 parent is also set on the record's Candidates (parent_key).
        status   set only the status of a record: payload { "status" }. The
                 thing ended or was dropped in the world; the record stays.
        merge    two records found to be one: merge_source_id goes, and
                 everything that pointed at it points at the record kept.
        remove   delete a record that was never right. Refused while a
                 Candidate of it is not re-recorded with a rejecting Verdict
                 (neither, other-entity), which it keeps.
      update, status, merge, remove: the record is target_id, or the record of
        candidate_id. Each refuses a record that does not exist, when proposed
        and when applied.
      document_ids: the Documents that show the change; required on update
        and status. Applied, they become sources of the record.
      An Edit giving an Initiative status announced needs a Mention of it
        from a Document published outside the Entity's own sites.
      confidence: 0 to 1, how sure you are.
      payload: column -> value. On a create, only title, tagline or
        category_id, set over what comes from the Candidate: status and
        first-named day come from the Candidate alone.

  edits pending [--sweep <id>]
      Pending Edits for approval, least sure first, each with its Candidate.

  edits approve <edit id>... | --sweep <id>
  edits reject  <edit id>... | --sweep <id>
      Decide pending Edits: the ones named, or all pending Edits of a Sweep.

  edits approve --sweep <id> --through <edit id>
      "Approve everything above this line": the Sweep's pending Edits in the
      approval table's order (least sure first, then as proposed), up to and
      including that Edit. The ones below stay pending.

  edits apply <edit id>... | --sweep <id>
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

const named = ({ values, positionals }) => (positionals.length ? { ids: positionals } : { sweepId: values.sweep })

const commands = {
  'edits propose': (db, { values, input, by }) => proposeEdits(db, { by, sweepId: values.sweep, edits: input() }),
  'edits pending': (db, { values }) => pendingEdits(db, { sweepId: values.sweep }),
  'edits approve': (db, args) =>
    args.values.through
      ? approveThrough(db, { sweepId: args.values.sweep, editId: args.values.through, by: args.by })
      : decideEdits(db, { ...named(args), decision: 'approved', by: args.by }),
  'edits reject': (db, args) => decideEdits(db, { ...named(args), decision: 'rejected', by: args.by }),
  'edits apply': (db, args) => applyEdits(db, named(args)),
}

await run({ argv: process.argv.slice(2), help: HELP, options: { sweep: { type: 'string' }, through: { type: 'string' } }, commands })
