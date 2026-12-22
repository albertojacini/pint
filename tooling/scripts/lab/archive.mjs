#!/usr/bin/env node
/**
 * `pnpm lab:archive <question>`: move a lab question to the archive, where it
 * still shows in Storybook. `--help` prints the text below.
 */

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const LAB = fileURLToPath(new URL('../../../app/src/lab', import.meta.url))

export const HELP = `pnpm lab:archive <question>

Move app/src/lab/<question> to app/src/lab/_archive/<today>-<question> with
git mv, and retitle its stories from 'Lab/<Title>' to
'Archive/<today> · <Title>'. <today> is YYYY-MM-DD.
`

const question = process.argv[2]
if (!question || question === '--help') {
  console.log(HELP)
  process.exit(question ? 0 : 1)
}

const from = join(LAB, question)
if (!existsSync(from) || question.startsWith('_')) throw new Error(`No lab question at ${from}`)

const today = new Date().toLocaleDateString('sv-SE') // YYYY-MM-DD, local time
const to = join(LAB, '_archive', `${today}-${question}`)
if (existsSync(to)) throw new Error(`${to} already exists`)

execFileSync('mkdir', ['-p', join(LAB, '_archive')])
execFileSync('git', ['mv', from, to], { stdio: 'inherit' })

for (const name of readdirSync(to)) {
  if (!/\.tsx?$/.test(name)) continue
  const file = join(to, name)
  const source = readFileSync(file, 'utf8')
  const moved = source
    // One folder deeper: relative imports that leave the question folder.
    .replace(/(from\s+|import\()(['"])\.\.\//g, '$1$2../../')
    .replace(/title:\s*(['"])Lab\//g, `title: $1Archive/${today} · `)
  if (moved !== source) writeFileSync(file, moved)
}

console.log(`Archived ${question} → ${to}`)
