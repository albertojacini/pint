#!/usr/bin/env node
/**
 * Command line for the Enrichment pipeline: `pnpm enrichment <command>`. A
 * thin shell over store.mjs and approval.mjs; `--help` prints the text below.
 */

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { run } from '../db/command-line.mjs'
import { documentText } from '../documents/store.mjs'
import {
  startPass,
  approvePass,
  passReport,
  passCoverage,
  passGaps,
  recordGap,
  targetOptions,
  answerGap,
  iconPrecedents,
  relevanceSet,
  recordRelevance,
  moveRelevance,
  approveRelevance,
  recordsByCheckDay,
  recordBrief,
  collectDocument,
  supplyDocument,
  inShort,
} from './store.mjs'
import { approvalTable, writeIconSheet, writeArtifactSheet } from './approval.mjs'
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
      sure first, with their warnings; the relevance proposed, as a list
      ranked by level, * on each record whose level is pending; the questions waiting for the user;
      the Gaps waiting for a Document; the Gaps no vocabulary fits; the Gaps
      not found. When the Pass proposes icons, writes their contact sheet (the
      proposed icons next to their siblings' at 16 and 40px, drawn by the
      app's component) and opens it; approve icon Edits one leaf Category at
      a time. When it proposes Artifacts, writes and opens their preview too,
      each drawn by the component the app's pages use. Decide with \`pnpm research edits approve|reject --pass <id>\`
      or by id; give the right value with \`gaps answer\`. --full: as JSON.

  pass approve <pass id>
      Close the Pass. Refused while a Gap has no outcome, or an Edit of the
      Pass is pending, or approved and not applied. Sets today as the check
      day of each record all of whose Gaps were settled, none left waiting,
      and as the day the Entity and root were last described.

  pass coverage --entity <id|slug|name> [--full]
      Each root Category with its last approved Pass and the open one.

  gaps list --pass <id> [--outcome open|proposed|confirmed|not-found|no-fit|not-applicable|waiting]
      The Pass's Gaps, in order, each with its record (title, Category, the
      field's current value) and its latest Edit.

  gaps record --gap <id>                                          (JSON input)
      Say how a Gap ended: { "outcome", ... }
        proposed        "value", "confidence" (0 to 1): proposes the Edit
                        that sets the field (checked as Edits are: an icon
                        outside the vocabulary is refused). Prints its
                        warnings (a sibling that would look the same).
                        A read field also gives "document_id" and "quote",
                        the exact wording, refused when not in the
                        Document's text, and "dated" (YYYY-MM-DD, the day
                        the Document bears) when it bears one: a value that
                        replaces another leaves a Change of that day; or, when several Documents were
                        read, "readings": [{ "value", "quote",
                        "document_id", "dated" (YYYY-MM-DD, the day the
                        Document bears) }], which the store settles: the
                        higher Publisher tier wins, then the most recent;
                        the other values are kept (superseded); two
                        official Documents of about the same date that
                        disagree make the Gap wait for an answer. A
                        tagline (at most 100 characters) and a description
                        give "cited_ids", the Documents they are
                        written from, and no quote. A value the record
                        already has is recorded as confirmed, with no Edit;
                        its Documents become sources of the record.
                        A cost is whole units, in EUR unless "currency" says
                        otherwise. targets: "value" is [{ provision_id,
                        effect, document_id, quote }], each its own target
                        Edit. figures: [{ label, value, unit, standing, day,
                        document_id, quote }], each its own figure Edit; one
                        with a label, standing and day the record has, and
                        another number, corrects it. changes: [{ kind, date,
                        description, type, field, old_value, new_value,
                        document_id, quote }], each its own change Edit
                        (\`pnpm research --help\`, change). artifacts: [{ title, type,
                        content: { columns, rows }, as_of, note,
                        document_ids }], each its own artifact Edit, with no
                        quote; one with a title the record has replaces that
                        Artifact's content. A first-named day no Administration covers
                        waits for an answer.
                        relevance is not proposed here, but with its
                        whole set (relevance record).
        no-fit          "reason": the vocabulary entry that is missing.
                        Judged fields with a vocabulary (icon) only.
        not-found       "consulted_ids": the Documents looked in. Read fields only.
        not-applicable  "reason".
        waiting         "waiting_for": document | answer, "waiting_on": what
                        the Document should hold and where, or the question.
      Prints the Gap, "edits" (the Edits proposed: none unless proposed, one
      per target, Figure, Change or Artifact) and "warnings". Saying it again as stored writes nothing;
      saying something else replaces it and withdraws its pending Edits. A
      Gap whose Edit the user approved is refused.

  gaps answer --gap <id> [--documents <id,...>] [--dated <day>]    (JSON input)
      The user's right value for a Gap (input: the value): becomes its Edit,
      proposed and approved by the user (--by). A read field names the
      Documents that show it (--documents), and the day they bear (--dated,
      YYYY-MM-DD), if any. Figures and Changes keep their quote; [] says there is none to
      add, and settles the Gap. A pending Edit of the Gap is
      withdrawn first. Prints the Gap and "edits", to apply with
      \`pnpm research edits apply\`: none when the value is the record's
      (confirmed), or a first-named day no Administration covers (the Gap
      waits, asking for the Administration).

  relevance set --pass <id>
      What the judge of relevance reads: every record under the root with an
      open relevance Gap ("to_judge"), as the Pass would leave it (values
      proposed and not applied count), and those that have a level already
      ("standing"). Refused while a read Gap has no outcome.

  relevance record --pass <id>                                    (JSON input)
      The levels of the whole set, all or none: an array of { "gap_id",
      "level" (1 to 4), "confidence", "reason"? }. Refused when an open
      relevance Gap is left out, or a read Gap has no outcome. Each proposes
      its Edit, or stands when the record has that level already (confirmed).

  relevance move --pass <id> --record <id> --level <1 to 4>
      Move a record to another level of the ranked list before approving it:
      its pending Edit is replaced by the user's (--by).

  relevance approve --pass <id>
      Approve the ranked list: every pending relevance Edit of the Pass. Then
      \`pnpm research edits apply\`.

  record list --entity <id|slug|name> [--full]
      The Entity's records by check day, never checked first and then the
      oldest, each with its root Category: which Pass to run next. Those over
      and checked once come last, as nothing in them goes stale. --full: as JSON.

  record brief --pass <id> --record <id>
      What the reader of one record needs: the record, its Figures, its Changes, its Artifacts, its Gaps, and where to
      look, in order: its Documents (sources), its Entity's own sites, then
      the web; the Documents an earlier Pass consulted for the same fields
      and did not find them in (consulted_before, with the newer snapshot of
      each that has changed); and the Documents collected for its Gaps so far.

  record targets --pass <id> [--entity <id|slug|name>]
      The Provisions an Initiative of the Pass may target: its Entity's
      under the root, or another Entity's (--entity).

  documents fetch --gaps <id,...> --url <url> [--offline]
      Fetch an address as a browser would (a Wikipedia article through its
      API; an API's JSON as it is) and store it as a Document (a
      snapshot; an unchanged text stores nothing), linked to the Gaps it was
      collected for. Prints the Document: Publisher, own, tier, change. A
      failed fetch is logged and says how the address answered.

  documents add --gaps <id,...> --url <url> --from <file> [--obtained browser|supplied] [--title <t>]
      A page or file obtained another way, stored as the address's Document
      exactly as if fetched: .html/.htm as a page, .pdf as a PDF, anything
      else as text.

  documents text <document id> [--plain]
      A Document with its text, to read it. --plain: the text alone.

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
      proposed: () => `proposed ${inShort(g.value)}${g.quote ? ` ("${g.quote}")` : ''}${g.edit ? `, Edit ${g.edit.state}` : ''}`,
      confirmed: () => `confirmed ${inShort(g.value)}`,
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
    ...edits.map((e) => `  ${e.state.padEnd(8)} ${e.id}  ${e.operation} ${inShort(e.payload)}`),
    '',
    'Log',
    ...log.map((l) => `  ${stamp(l.at)}  ${l.action.padEnd(16)} ${l.message}`),
  ].join('\n')
}

// A figure Edit: the Figure it adds, or the one it corrects and what it changes.
function figureAsText({ payload: { figure_id, quote, ...set }, figure }) {
  const say = (f) => `${f.label} ${f.value} ${f.unit}, ${f.standing}${f.day ? `, ${f.day}` : ''}`
  if (!figure) return `Figure ${say(set)}`
  return set.value === null ? `no longer has Figure ${say(figure)}` : `Figure ${say({ ...figure, ...set })} (was ${say(figure)})`
}

// A change Edit: the Change it adds, or the one it corrects and what it changes.
function changeAsText({ payload: { change_id, quote, ...set }, change }) {
  const say = (c) =>
    [
      `${c.date}${c.seen ? ' (the day Pint saw it)' : ''}, ${c.kind}${c.type === 'planned' ? ', planned' : ''}`,
      c.description,
      c.field && `${c.field}: ${c.old_value ?? '?'} -> ${c.new_value ?? '?'}`,
    ]
      .filter(Boolean)
      .join('; ')
  if (!change) return `Change ${say(set)}`
  return set.kind === null ? `no longer has Change ${say(change)}` : `Change ${say({ ...change, ...set })} (was ${say(change)})`
}

// An artifact Edit: the table it creates, or the one it replaces and what it was; drawn in the preview.
function artifactAsText({ payload: set, artifact }) {
  const say = ({ title, type, content: { rows }, as_of }) =>
    `"${title}", ${type} of ${rows.length} rows${type === 'series' ? `, ${rows[0].period} to ${rows.at(-1).period}` : ''}, as of ${as_of}`
  if (!artifact) return `Artifact ${say(set)}: ${set.note}`
  return set.content === null ? `no longer has Artifact ${say(artifact)}` : `Artifact ${say({ ...artifact, ...set })} (was ${say(artifact)}): ${set.note}`
}

// The ranked list: a level at a time, * on the records whose level is pending.
const rankedAsText = ({ pending, levels }) => [
  `Relevance, ranked (${pending} pending, marked *)`,
  ...levels.flatMap(({ level, records }) => [
    `  Level ${level}`,
    ...records.map((r) =>
      [
        `    ${r.edit_id ? '*' : ' '} ${r.id}  ${r.title} (${r.kind})`,
        r.edit_id && r.confidence.toFixed(2),
        r.edit_id && r.was !== null && `was ${r.was}`,
        r.reason,
      ]
        .filter(Boolean)
        .join('  ')
    ),
  ]),
  '',
]

function approvalAsText({ pass, counts, edits, relevance, questions, documents, no_fit, not_found }, sheet, preview) {
  const list = (title, items, line) => [`${title} (${items.length})`, ...items.map((i) => `  ${line(i)}`), '']
  return [
    `Approval of Pass ${pass.id}: ${pass.entity.name}, ${pass.category.title}${pass.open ? '' : ' (approved)'}`,
    `Gaps: ${tallyAsText(counts)}.`,
    '',
    ...list('Pending Edits, least sure first', edits, (e) =>
      [
        `${e.confidence.toFixed(2)}  ${e.id}  ${e.gap?.record.title ?? e.target?.title}: ${
          e.operation === 'figure'
            ? figureAsText(e)
            : e.operation === 'change'
            ? changeAsText(e)
            : e.operation === 'artifact'
            ? artifactAsText(e)
            : e.provision
            ? `${e.payload.effect ? `${e.payload.effect} ` : 'no longer targets '}${e.provision.title} (${e.provision.entity})`
            : Object.entries(e.payload)
                .map(([k, v]) => `${k} = ${JSON.stringify(v)}`)
                .join(', ')
        }`,
        ...(e.gap?.quote ? [`        "${e.gap.quote}" (${e.gap.document.tier}, ${e.gap.document.url})`] : []),
        ...(e.gap?.cited ?? []).map((d) => `        cites ${d.url} (${d.tier})`),
        ...(e.gap?.superseded ?? []).map((r) => `        over ${JSON.stringify(r.value)}: "${r.quote}" (${r.tier}, ${r.dated}, ${r.url})`),
        ...e.warnings.map((w) => `        ! ${w}`),
      ].join('\n')
    ),
    ...(relevance ? rankedAsText(relevance) : []),
    ...(sheet ? [`Contact sheet of the icons: ${sheet}`, ''] : []),
    ...(preview ? [`Preview of the Artifacts: ${preview}`, ''] : []),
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

function recordsAsText(rows) {
  const width = Math.max(0, ...rows.map((r) => (r.category?.key ?? 'no Category').length))
  return rows
    .map((r) => `${r.checked_on ?? 'never     '}  ${(r.category?.key ?? 'no Category').padEnd(width)}  ${r.title} (${[r.kind, r.status, r.over && 'over'].filter(Boolean).join(', ')})`)
    .join('\n')
}

const commands = {
  'pass start': (db, { values, by }) => startPass(db, { entity: values.entity, category: values.category, by }),
  'pass report': async (db, { values, positionals }) => {
    const report = await passReport(db, positionals[0])
    return values.full ? report : reportAsText(report)
  },
  'pass approval': async (db, { values, positionals }) => {
    const table = await approvalTable(db, positionals[0])
    const sheet = await writeIconSheet(db, table)
    const preview = await writeArtifactSheet(db, table)
    if (!values['no-open']) for (const file of [sheet, preview]) if (file) execFileSync('open', [file])
    return values.full ? { ...table, contact_sheet: sheet, artifact_preview: preview } : approvalAsText(table, sheet, preview)
  },
  'pass approve': (db, { positionals, by }) => approvePass(db, { passId: positionals[0], by }),
  'pass coverage': async (db, { values }) => {
    const rows = await passCoverage(db, { entity: values.entity })
    return values.full ? rows : coverageAsText(rows)
  },
  'gaps list': (db, { values }) => passGaps(db, values.pass, { outcome: values.outcome }),
  'gaps record': (db, { values, input, by }) => recordGap(db, { gapId: values.gap, by, ...input() }),
  'gaps answer': (db, { values, input, by }) => answerGap(db, { gapId: values.gap, value: input(), by, document_ids: ids(values.documents), dated: values.dated }),
  'relevance set': (db, { values }) => relevanceSet(db, values.pass),
  'relevance record': (db, { values, input, by }) => recordRelevance(db, { passId: values.pass, by, levels: input() }),
  'relevance move': (db, { values, by }) => moveRelevance(db, { passId: values.pass, recordId: values.record, level: Number(values.level), by }),
  'relevance approve': (db, { values, by }) => approveRelevance(db, { passId: values.pass, by }),
  'record list': async (db, { values }) => {
    const rows = await recordsByCheckDay(db, { entity: values.entity })
    return values.full ? rows : recordsAsText(rows)
  },
  'record brief': (db, { values }) => recordBrief(db, { passId: values.pass, recordId: values.record }),
  'record targets': (db, { values }) => targetOptions(db, { passId: values.pass, entity: values.entity }),
  'documents fetch': (db, { values }) => collectDocument(db, { gapIds: ids(values.gaps), url: values.url, offline: values.offline }),
  'documents add': (db, { values }) =>
    supplyDocument(db, {
      gapIds: ids(values.gaps),
      url: values.url,
      file: basename(values.from),
      bytes: readFileSync(values.from),
      obtained: values.obtained,
      title: values.title,
    }),
  'documents text': async (db, { values, positionals }) => {
    const document = await documentText(db, positionals[0])
    return values.plain ? document.text : document
  },
  'icons precedent': (db, { values }) => iconPrecedents(db, { provision: values.provision, idea: values.idea, category: values.category }),
  'icons vocabulary': () => vocabulary,
  fields: () => FIELDS.map(({ outOfDate, notApplicable, ...entry }) => ({ ...entry, goes_out_of_date: !!outOfDate, can_be_not_applicable: !!notApplicable })),
}

// "a,b" -> ['a', 'b']
const ids = (list) => (list ? list.split(',').map((s) => s.trim()).filter(Boolean) : [])

const options = {
  entity: { type: 'string' },
  record: { type: 'string' },
  gaps: { type: 'string' },
  documents: { type: 'string' },
  dated: { type: 'string' },
  url: { type: 'string' },
  from: { type: 'string' },
  obtained: { type: 'string' },
  title: { type: 'string' },
  offline: { type: 'boolean' },
  plain: { type: 'boolean' },
  category: { type: 'string' },
  full: { type: 'boolean' },
  'no-open': { type: 'boolean' },
  pass: { type: 'string' },
  gap: { type: 'string' },
  outcome: { type: 'string' },
  level: { type: 'string' },
  provision: { type: 'string' },
  idea: { type: 'string' },
}

await run({ argv: process.argv.slice(2), help: HELP, options, commands })
