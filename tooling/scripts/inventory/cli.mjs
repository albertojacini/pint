#!/usr/bin/env node
/**
 * Command line for the Inventory pipeline: `pnpm inventory <command>`. A thin
 * shell over store.mjs; `--help` prints the text below.
 */

import { run } from '../db/command-line.mjs'
import { startSweep, approveSweep, sweepReport, sweepCoverage } from './store.mjs'

export const HELP = `pnpm inventory <command> [options]

The Inventory pipeline's store: Sweeps of an Entity, one root Category at a
time. It validates, stores and logs; it never judges. Vocabulary:
GLOSSARY.md, "Pipeline".

Results are printed as JSON on stdout (reports as text); the target database
is printed on stderr before anything runs. Every command that writes appends
a line to the Sweep's log.

Commands

  sweep start --entity <id|slug|name> --category <id|key|title>
      The open Sweep of an Entity and a root Category: the one already open
      (an interrupted Sweep is resumed this way), or a new one once the last
      is approved. A Category below the root is refused. Prints the Sweep;
      its id is what the commands below take.

  sweep approve <sweep id>
      Close the Sweep: the user has decided on what it proposed.

  sweep report <sweep id> [--full]
      The story of a Sweep, from its rows and its log. --full: as JSON.

  sweep coverage --entity <id|slug|name> [--full]
      Each root Category of the Entity with its last approved Sweep and the
      Sweep open on it now. --full: as JSON.

Options

  --prod          Target production, read from .env.prod. Default: the local
                  database, or DATABASE_URL.
  --by <name>     Who is running or deciding. Default: $USER.
  --help          Print this.
`

const stamp = (at) => (at ? new Date(at).toISOString().slice(0, 16).replace('T', ' ') : '')

// A Sweep's report for a person: the same facts as --full, as lines.
function reportAsText({ sweep, log }) {
  return [
    `Sweep ${sweep.id}`,
    `${sweep.entity.name}, ${sweep.category.title}. Started by ${sweep.started_by} on ${stamp(sweep.created_at)}. ${
      sweep.open ? 'Open.' : `Approved by ${sweep.approved_by} on ${stamp(sweep.approved_at)}.`
    }`,
    '',
    'Log',
    ...log.map((l) => `  ${stamp(l.at)}  ${l.action.padEnd(22)} ${l.message}`),
  ].join('\n')
}

// The coverage table for a person: one line per root Category.
function coverageAsText(rows) {
  const width = Math.max(...rows.map((r) => r.category.title.length))
  return [
    `${'Root Category'.padEnd(width)}  Last swept        Open Sweep`,
    ...rows.map(
      ({ category, last_approved, open_sweep }) =>
        `${category.title.padEnd(width)}  ${(last_approved ? stamp(last_approved.approved_at) : 'never').padEnd(16)}  ${
          open_sweep ? `${open_sweep.id}, since ${stamp(open_sweep.created_at)}` : ''
        }`
    ),
  ].join('\n')
}

const commands = {
  'sweep start': (db, { values, by }) => startSweep(db, { entity: values.entity, category: values.category, by }),
  'sweep approve': (db, { positionals, by }) => approveSweep(db, { sweepId: positionals[0], by }),
  'sweep report': async (db, { values, positionals }) => {
    const report = await sweepReport(db, positionals[0])
    return values.full ? report : reportAsText(report)
  },
  'sweep coverage': async (db, { values }) => {
    const rows = await sweepCoverage(db, { entity: values.entity })
    return values.full ? rows : coverageAsText(rows)
  },
}

const options = { entity: { type: 'string' }, category: { type: 'string' }, full: { type: 'boolean' } }

await run({ argv: process.argv.slice(2), help: HELP, options, commands })
