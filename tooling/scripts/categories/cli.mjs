#!/usr/bin/env node
/**
 * Command line for the Category tree: `pnpm categories <command>`.
 * A thin shell over categories.mjs; `--help` prints the text below.
 */

import { parseArgs } from 'node:util'
import { resolveTarget, describeTarget, connect } from '../db/target.mjs'
import { syncCategories, findCategories, inTransaction, dryRun } from './categories.mjs'
import { categoriesTree } from './tree.mjs'

export const HELP = `pnpm categories <command> [options]

The Category tree: Pint's policy areas, the same for every Entity. The tree is
tooling/scripts/categories/tree.mjs; a database is made to match it. Never edit
tax_categories rows directly.

Results are printed as JSON on stdout; the target database is printed on
stderr before anything runs.

Commands

  sync [--commit]
      Make the Category tree in the database match the one in git, matching by
      key: new keys are created, changed nodes are renamed or moved in place,
      keys no longer in the file are deleted. Refused while anything points at
      a Category to delete. Prints what changes; writes it only with --commit.

  find [--text <words>]
      The tree in the database: each node with its id, its key, its path from
      the root and a line on what belongs there. --text matches part of a
      path, ignoring case.

Options

  --prod          Target production, read from .env.prod
                  (DATABASE_CONNECTION_POOLER_URL). Default: the local
                  database, or DATABASE_URL.
  --help          Print this.
`

const OPTIONS = {
  prod: { type: 'boolean', default: false },
  help: { type: 'boolean', default: false },
  commit: { type: 'boolean', default: false },
  text: { type: 'string' },
}

const COMMANDS = {
  sync: async (db, o) => ({
    committed: o.commit,
    ...(await (o.commit ? inTransaction : dryRun)(db, () => syncCategories(db, categoriesTree))),
  }),
  find: (db, o) => findCategories(db, { text: o.text }),
}

const { values, positionals } = parseArgs({ options: OPTIONS, allowPositionals: true })
const command = COMMANDS[positionals[0]]
if (values.help || !command) {
  console.log(HELP)
  // Not process.exit: it can cut a long text short when stdout is a pipe.
  process.exitCode = values.help ? 0 : 1
} else {
  const target = resolveTarget({ prod: values.prod })
  console.error(describeTarget(target))
  const db = await connect(target)
  try {
    console.log(JSON.stringify(await command(db, values), null, 2))
  } finally {
    await db.end()
  }
}
