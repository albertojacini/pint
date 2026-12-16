#!/usr/bin/env node
/**
 * Command line for the Enrichment pipeline: `pnpm enrichment <command>`. A
 * thin shell over store.mjs and approval.mjs; `--help` prints the text below.
 */

import { execFileSync } from 'node:child_process'
import { run } from '../db/command-line.mjs'
import { startPass, approvePass, passReport, passCoverage, passGaps, recordGap, answerGap, iconPrecedents } from './store.mjs'
import { approvalTable, writeIconSheet } from './approval.mjs'
import { FIELDS } from './fields.mjs'
import * as vocabulary from '../../../app/src/lib/icons/vocabulary.mjs'

export const HELP = `pnpm enrichment <command> [options]

The Enrichment pipeline's store: Passes that describe an Entity's accepted
Provisions and Initiatives, one root Category at a time. It validates, stores
and logs; it never judges. Values reach the records only as Edits
(\`pnpm research edits\`). Vocabulary: GLOSSARY.md, "Pipeline".

Results are printed as JSON on stdout (reports as text); the target database
is printed on stderr before anything runs. Every command that writes appends
a line to the Pass's log.

Commands

  pass start --entity <id|slug|name> --category <id|key|title>
      The open Pass of an Entity and a root Category: the one already open
      (an interrupted Pass is resumed this way), or a new one, with its Gaps:
      one per field of the field list (tooling/scripts/enrichment/fields.mjs)
      on each record under the root that is empty or out of date, and not
      left not found, no fit or not applicable by an earlier Pass on the same
      basis. Refused while a Sweep of the same Entity and root is open (and a
      Sweep is refused while the Pass is). A Category below the root is refused.

  pass report <pass id> [--full]
      The story of a Pass: its Gaps by outcome, its Edits, its log. --full: as JSON.

  pass approval <pass id> [--full] [--no-open]
      The approval table, where every Pass ends: its pending Edits, least
      sure first, with their warnings; the questions waiting for the user;
      the Gaps waiting for a Document; the Gaps no vocabulary fits; the Gaps
      not found. When the Pass proposes icons, writes their contact sheet (the
      proposed icons next to their siblings' at 16 and 40px, drawn by the
      app's component) and opens it; approve icon Edits one leaf Category at
      a time. Decide with \`pnpm research edits approve|reject --pass <id>\`
      or by id; give the right value with \`gaps answer\`. --full: as JSON.

  pass approve <pass id>
      Close the Pass. Refused while a Gap has no outcome, or an Edit of the
      Pass is pending, or approved and not applied.

  pass coverage --entity <id|slug|name> [--full]
      Each root Category with its last approved Pass and the open one.

  gaps list --pass <id> [--outcome open|proposed|not-found|no-fit|not-applicable|waiting]
      The Pass's Gaps, in order, each with its record (title, Category, the
      field's current value) and its latest Edit.

  gaps record --gap <id>                                          (JSON input)
      Say how a Gap ended: { "outcome", ... }
        proposed        "value", "confidence" (0 to 1): proposes the Edit
                        that sets the field (checked as Edits are: an icon
                        outside the vocabulary is refused). Prints its
                        warnings (a sibling that would look the same).
        no-fit          "reason": the vocabulary entry that is missing.
                        Judged fields only.
        not-found       "consulted_ids": the Documents looked in. Read fields only.
        not-applicable  "reason".
        waiting         "waiting_for": document | answer, "waiting_on": what
                        the Document should hold and where, or the question.
      Saying it again as stored writes nothing; saying something else
      replaces it and withdraws its pending Edit. A Gap whose Edit the user
      approved is refused.

  gaps answer --gap <id>                                          (JSON input)
      The user's right value for a Gap (input: the value): becomes its Edit,
      proposed and approved by the user (--by). A pending Edit of the Gap is
      rejected first. Apply it with \`pnpm research edits apply\`.

  icons precedent (--provision <id> | --idea <id> | --category <id|key|title>)
      The icons already used for the same Idea or leaf Category, in any
      Entity, most used first: reuse them unless a local brand applies.

  icons vocabulary
      The icon vocabulary (app/src/lib/icons/vocabulary.mjs): glyphs with
      their meaning, badges with theirs, logos, palette, text lengths.

  fields
      The field list: what a Pass fills, on which kind of record, read or judged.

Options

  --prod          Target production, read from .env.prod. Default: the local
                  database, or DATABASE_URL.
  --json <json>   JSON input inline.
  --file <path>   JSON input from a file. With neither, it is read from stdin.
  --by <name>     Who is asking. Default: $USER.
  --help          Print this.
`

const stamp = (at) => new Date(at).toISOString().slice(0, 16).replace('T', ' ')

const tallyAsText = (tally) =>
  Object.entries(tally)
    .map(([k, n]) => `${n} ${k}`)
    .join(', ')

// How a Gap stands, for a person.
const gapAsText = (g) =>
  `${g.record.title} (${g.record.category?.key ?? 'no Category'}): ${g.field} ${
    {
      proposed: () => `proposed ${JSON.stringify(g.value)}${g.edit ? `, Edit ${g.edit.state}` : ''}`,
      'not-found': () => `not found in ${g.consulted_ids.length} Documents`,
      'no-fit': () => `no fit: ${g.reason}`,
      'not-applicable': () => `not applicable: ${g.reason}`,
      waiting: () => `waiting for ${g.waiting_for}: ${g.waiting_on}`,
    }[g.outcome]?.() ?? 'open'
  }`

function reportAsText({ pass, counts, gaps, edits, log }) {
  return [
    `Pass ${pass.id}`,
    `${pass.entity.name}, ${pass.category.title}. Started by ${pass.started_by} on ${stamp(pass.created_at)}. ${
      pass.open ? 'Open.' : `Approved by ${pass.approved_by} on ${stamp(pass.approved_at)}.`
    }`,
    '',
    `Gaps: ${tallyAsText(counts)}.`,
    ...gaps.map((g) => `  ${gapAsText(g)}`),
    '',
    `Edits (${edits.length})`,
    ...edits.map((e) => `  ${e.state.padEnd(8)} ${e.id}  ${e.operation} ${JSON.stringify(e.payload)}`),
    '',
    'Log',
    ...log.map((l) => `  ${stamp(l.at)}  ${l.action.padEnd(16)} ${l.message}`),
  ].join('\n')
}

function approvalAsText({ pass, counts, edits, questions, documents, no_fit, not_found }, sheet) {
  const list = (title, items, line) => [`${title} (${items.length})`, ...items.map((i) => `  ${line(i)}`), '']
  return [
    `Approval of Pass ${pass.id}: ${pass.entity.name}, ${pass.category.title}${pass.open ? '' : ' (approved)'}`,
    `Gaps: ${tallyAsText(counts)}.`,
    '',
    ...list('Pending Edits, least sure first', edits, (e) =>
      [
        `${e.confidence.toFixed(2)}  ${e.id}  ${e.gap?.record.title ?? e.target?.title}: ${Object.entries(e.payload)
          .map(([k, v]) => `${k} = ${JSON.stringify(v)}`)
          .join(', ')}`,
        ...e.warnings.map((w) => `        ! ${w}`),
      ].join('\n')
    ),
    ...(sheet ? [`Contact sheet of the icons: ${sheet}`, ''] : []),
    ...list('Questions', questions, (g) => `${g.id}  ${g.record.title}: ${g.waiting_on}`),
    ...list('Waiting for a Document', documents, (g) => `${g.id}  ${g.record.title}: ${g.waiting_on}`),
    ...list('No fit: missing from the vocabulary', no_fit, (g) => `${g.record.title}: ${g.reason}`),
    ...list('Not found', not_found, (g) => `${g.record.title}: ${g.field}, ${g.consulted_ids.length} Documents consulted`),
  ].join('\n')
}

function coverageAsText(rows) {
  const width = Math.max(...rows.map((r) => r.category.title.length))
  return [
    `${'Root Category'.padEnd(width)}  Last Pass         Open Pass`,
    ...rows.map(
      ({ category, last_approved, open_pass }) =>
        `${category.title.padEnd(width)}  ${(last_approved ? stamp(last_approved.approved_at) : 'never').padEnd(16)}  ${
          open_pass ? `${open_pass.id}, since ${stamp(open_pass.created_at)}` : ''
        }`
    ),
  ].join('\n')
}

const commands = {
  'pass start': (db, { values, by }) => startPass(db, { entity: values.entity, category: values.category, by }),
  'pass report': async (db, { values, positionals }) => {
    const report = await passReport(db, positionals[0])
    return values.full ? report : reportAsText(report)
  },
  'pass approval': async (db, { values, positionals }) => {
    const table = await approvalTable(db, positionals[0])
    const sheet = await writeIconSheet(db, positionals[0])
    if (sheet && !values['no-open']) execFileSync('open', [sheet])
    return values.full ? { ...table, contact_sheet: sheet } : approvalAsText(table, sheet)
  },
  'pass approve': (db, { positionals, by }) => approvePass(db, { passId: positionals[0], by }),
  'pass coverage': async (db, { values }) => {
    const rows = await passCoverage(db, { entity: values.entity })
    return values.full ? rows : coverageAsText(rows)
  },
  'gaps list': (db, { values }) => passGaps(db, values.pass, { outcome: values.outcome }),
  'gaps record': (db, { values, input, by }) => recordGap(db, { gapId: values.gap, by, ...input() }),
  'gaps answer': (db, { values, input, by }) => answerGap(db, { gapId: values.gap, value: input(), by }),
  'icons precedent': (db, { values }) => iconPrecedents(db, { provision: values.provision, idea: values.idea, category: values.category }),
  'icons vocabulary': () => vocabulary,
  fields: () => FIELDS.map(({ outOfDate, notApplicable, ...entry }) => ({ ...entry, goes_out_of_date: !!outOfDate, can_be_not_applicable: !!notApplicable })),
}

const options = {
  entity: { type: 'string' },
  category: { type: 'string' },
  full: { type: 'boolean' },
  'no-open': { type: 'boolean' },
  pass: { type: 'string' },
  gap: { type: 'string' },
  outcome: { type: 'string' },
  provision: { type: 'string' },
  idea: { type: 'string' },
}

await run({ argv: process.argv.slice(2), help: HELP, options, commands })
