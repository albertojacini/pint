#!/usr/bin/env node
/**
 * Command line for the Category tree: `pnpm categories <command>`.
 * A thin shell over categories.mjs; `--help` prints the text below.
 */

import { run } from '../db/command-line.mjs'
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

const commands = {
  sync: async (db, { values }) => ({
    committed: values.commit,
    ...(await (values.commit ? inTransaction : dryRun)(db, () => syncCategories(db, categoriesTree))),
  }),
  find: (db, { values }) => findCategories(db, { text: values.text }),
}

await run({
  argv: process.argv.slice(2),
  help: HELP,
  options: { commit: { type: 'boolean', default: false }, text: { type: 'string' } },
  commands,
})
