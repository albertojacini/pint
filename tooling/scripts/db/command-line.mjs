/**
 * What the command lines in tooling/scripts share: reading arguments and JSON input,
 * connecting to the target database, printing the result.
 */

import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { FetchFailed } from '../documents/fetch.mjs'
import { resolveTarget, describeTarget, connect } from './target.mjs'

const SHARED_OPTIONS = {
  prod: { type: 'boolean' },
  json: { type: 'string' },
  file: { type: 'string' },
  by: { type: 'string' },
  help: { type: 'boolean' },
}

/**
 * Run a command line: `commands` maps "noun verb" to
 * `(db, { values, positionals, input, by }) => result`. The result is printed
 * as JSON on stdout, or as it is when it is a string. The target database is
 * printed on stderr before anything runs. A failed fetch prints its message
 * alone and exits 1: agents read it to choose the next address, and a stack
 * trace buries it. Any other error is thrown.
 * @param {{ argv: string[], help: string, options: object, commands: Record<string, Function> }} cli
 *   options: the command line's own options, in parseArgs form.
 */
export async function run({ argv, help, options, commands }) {
  const { values, positionals } = parseArgs({ args: argv, options: { ...SHARED_OPTIONS, ...options }, allowPositionals: true })
  const name = positionals.slice(0, 2).join(' ')
  const command = commands[name]
  if (values.help || !command) {
    console.log(help)
    if (!values.help && name) throw new Error(`No command "${name}"`)
    return
  }
  // JSON input: inline, from a file, or from stdin. Read only when asked for.
  const input = () => JSON.parse(values.json ?? readFileSync(values.file ?? 0, 'utf8'))
  const target = resolveTarget({ prod: values.prod })
  console.error(describeTarget(target))
  const db = await connect(target)
  try {
    const result = await command(db, { values, positionals: positionals.slice(2), input, by: values.by ?? process.env.USER })
    console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2))
  } catch (error) {
    if (!(error instanceof FetchFailed)) throw error
    console.error(error.message)
    process.exitCode = 1
  } finally {
    await db.end()
  }
}
