#!/usr/bin/env node
/**
 * Command line for Edits: `pnpm research <command>`. A thin shell over
 * edits.mjs; `--help` prints the text below.
 */

import { run } from '../db/command-line.mjs'
import { proposeEdits, pendingEdits, decideEdits, applyEdits } from './edits.mjs'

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
        { "operation", "candidate_id", "confidence", "payload"? }
      operation: create, the record of a Candidate judged a Provision or an
        Initiative, which has none yet and no create waiting. The row starts
        from the Candidate (Entity, title, slug = key, tagline, Category,
        parent's record; status and first-named day only when read). Applied,
        the record is linked to the Documents its Candidate's Mentions are in.
      confidence: 0 to 1, how sure you are.
      payload: column -> value, set over what comes from the Candidate.

  edits pending [--sweep <id>]
      Pending Edits for approval, least sure first, each with its Candidate.

  edits approve <edit id>... | --sweep <id>
  edits reject  <edit id>... | --sweep <id>
      Decide pending Edits: the ones named, or all pending Edits of a Sweep.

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
  'edits approve': (db, args) => decideEdits(db, { ...named(args), decision: 'approved', by: args.by }),
  'edits reject': (db, args) => decideEdits(db, { ...named(args), decision: 'rejected', by: args.by }),
  'edits apply': (db, args) => applyEdits(db, named(args)),
}

await run({ argv: process.argv.slice(2), help: HELP, options: { sweep: { type: 'string' } }, commands })
