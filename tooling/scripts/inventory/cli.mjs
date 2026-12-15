#!/usr/bin/env node
/**
 * Command line for the Inventory pipeline: `pnpm inventory <command>`. A thin
 * shell over store.mjs; `--help` prints the text below.
 */

import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { run } from '../db/command-line.mjs'
import {
  startSweep,
  approveSweep,
  sweepReport,
  sweepCoverage,
  addChecklistEntries,
  closeChecklistEntry,
  sweepChecklist,
  earlierPlaces,
  collectDocument,
  supplyDocument,
  documentText,
  markDocumentRead,
  recordMentions,
  openMentions,
  recordCandidates,
  findCandidates,
} from './store.mjs'
import { approvalTable } from './approval.mjs'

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

  sweep approval <sweep id> [--full]
      The approval table, where every Sweep ends: every Verdict the Sweep
      gave, rejections included; its pending Edits, least sure first; the
      questions waiting for the user; how many Candidates of the Entity under
      the root are open, by what they wait for. Decide the Edits with
      \`pnpm research edits\`, then approve the Sweep. --full: as JSON.

  sweep approve <sweep id>
      Close the Sweep: the user has decided on what it proposed. Refused
      while a Checklist entry has no outcome or an Edit of the Sweep is
      pending, or approved and not applied.

  sweep report <sweep id> [--full]
      The story of a Sweep, from its rows and its log: its Checklist, each
      entry with its outcome and its Documents (new, changed or unchanged, how
      obtained, own or outside), the Mentions of each Document, the Candidates
      the Sweep recorded or changed, judged or waiting and why, and the log.
      --full: as JSON.

  sweep coverage --entity <id|slug|name> [--full]
      Each root Category of the Entity with its last approved Sweep and the
      Sweep open on it now. --full: as JSON.

  checklist add --sweep <id>                                    (JSON input)
      Add places to look, at the start or as the Sweep goes. One already on
      the Checklist is left as it is. Input: an array of { "place", "url"? }
      place: its name, unique in the Sweep ("Service catalogue").

  checklist close --sweep <id> --place <place> --outcome <outcome> [--reason <text>]
      Say how a place ended: read | unavailable | not-applicable. The last two
      need the reason, in one sentence.

  checklist show --sweep <id>
      The Checklist, each entry with its outcome and its Documents; each
      Document says how much of it has been read for the Sweep's root
      ("read": whole | category | null, still to read).

  checklist earlier --entity <id|slug|name>
      Where earlier Sweeps of the Entity looked, under every root Category:
      each place with its address, how it ended in each Sweep that had it
      (latest first) and the addresses collected under it. What a new
      Checklist starts from, besides the advice for the type of Entity.

  documents fetch --sweep <id> --place <place> --url <url> [--offline]
      Fetch an address as a browser would (HTML and PDF to text) and store it
      as a Document under that Checklist entry. A text unchanged since the
      address's last Document stores nothing ("change": "unchanged"); a changed
      text is a new Document and the old one stays. Fails saying how the
      address answered: then supply the page (below) or close the entry as
      unavailable. Prints the Document without its text, with its Publisher
      and whether it is the Entity's own.

  documents add --sweep <id> --place <place> --url <url> --from <path>
                [--obtained browser|supplied] [--title <title>]
      Store a page or file obtained another way as the Document of <url>, the
      same way as a fetched one: text read through the user's browser
      (--obtained browser), or a file the user supplies (default).
      --from: an .html, .pdf, or any other file read as text.

  documents text <document id> [--plain]
      A stored Document with its text, to read it for Mentions. --plain: the
      text alone, to save and search a large Document.

  documents read --sweep <id> --document <id> --scope whole|category
      Say that a Document the Sweep collected has been read for Mentions:
      whole (no later Sweep reads it again), or, for a large Document, for the
      Sweep's root Category only (later Sweeps of that root skip it). A
      changed page is a new Document, read afresh.

  mentions record --sweep <id> --document <id>                  (JSON input)
      Record what a Document the Sweep collected names: one Mention per
      wording, with no kind. A wording already recorded for the Document is
      left as it was. Input: an array of { "wording", "context"? }
      wording: the exact words. context: where it stands, one sentence.
      Prints all the Document's Mentions, with their ids.

  mentions open --sweep <id>
      The Mentions in the Documents the Sweep collected that no Candidate
      holds yet: what Resolution has left to do.

  candidates record --sweep <id>                                (JSON input)
      Create or update Candidates of the Sweep's Entity, matched by key; the
      key never changes, a field left out keeps its value. Input: an array of
        { "key", "title", "category", "names"?, "verdict"?, "reason"?,
          "other_entity"?, "waiting_for"?, "waiting_on"?, "tagline"?,
          "status"?, "first_named_on"?, "parent_key"?, "external_ids"?,
          "mentions"? }
      title and category (id, key or title, down to the leaf): required on a
      new Candidate.
      verdict: provision | initiative | neither | other-entity, with its
      reason in one line; other-entity names the Entity in other_entity.
      waiting_for: first-look | document (waiting_on: the place) | answer
      (waiting_on: the question). A Candidate has a Verdict, a wait, or
      both. A Verdict given alone ends the wait.
      A Candidate under another root Category than the Sweep's is recorded
      waiting for a first-look; its Verdict is that root's Sweep's.
      tagline: one line, at most 100 characters.
      status: only when a Document read states it. Of a Provision, planned |
      active | suspended | ended; of an Initiative, announced | planned |
      in_progress | delivered | dropped. An announced Initiative needs a
      Mention from a Document published outside the Entity's own sites.
      parent_key: a Provision's parent. external_ids: { "<scheme>": "<id>" }.
      mentions: ids of the Mentions behind it, added to those already there.
      A Mention added to a Candidate that has its record makes its Document
      one of the record's sources.

  candidates find --entity <id|slug|name> [--key <key>] [--text <wording>]
                  [--external-id <id>] [--category <id|key|title>]
                  [--waiting-for first-look|document|answer]
      Candidates of the Entity, rejected ones included, each with its
      Mentions. --text: title or one of the names, ignoring case.
      --category: that Category and all beneath it. Filters add up.

Options

  --offline       Fetch nothing: serve only stored Documents (the address's
                  last one) and refuse everything else. Also on when
                  INVENTORY_OFFLINE=1. For the evaluation.
  --prod          Target production, read from .env.prod. Default: the local
                  database, or DATABASE_URL.
  --by <name>     Who is running or deciding. Default: $USER.
  --help          Print this.
`

const stamp = (at) => (at ? new Date(at).toISOString().slice(0, 16).replace('T', ' ') : '')

// A Checklist for a person: each entry, its outcome, then its Documents.
const checklistAsText = (checklist) =>
  checklist.flatMap((e) => [
    `  ${(e.outcome ?? 'not done').padEnd(14)} ${e.place}${e.reason ? `: ${e.reason}` : ''}`,
    ...e.documents.map(
      (d) =>
        `      ${d.change.padEnd(9)} ${d.obtained.padEnd(8)} ${(d.own ? 'own' : 'outside').padEnd(7)} ${(d.read ? `read ${d.read}` : 'not read').padEnd(13)} ${d.url} (${d.publisher})`
    ),
  ])

// Where a Candidate stands, for a person.
const standingAsText = (c) =>
  [
    c.verdict && `${c.verdict}${c.verdict === 'other-entity' ? ` (${c.other_entity})` : ''}: ${c.reason}`,
    c.waiting_for && `waits for ${c.waiting_for}${c.waiting_on ? `: ${c.waiting_on}` : ''}`,
  ]
    .filter(Boolean)
    .join('; ')

const tallyAsText = (tally) =>
  Object.entries(tally)
    .map(([k, n]) => `${n} ${k}`)
    .join(', ')

// A Sweep's report for a person: the same facts as --full, as lines.
function reportAsText({ sweep, checklist, documents, mentions, candidates, counts, log }) {
  return [
    `Sweep ${sweep.id}`,
    `${sweep.entity.name}, ${sweep.category.title}. Started by ${sweep.started_by} on ${stamp(sweep.created_at)}. ${
      sweep.open ? 'Open.' : `Approved by ${sweep.approved_by} on ${stamp(sweep.approved_at)}.`
    }`,
    '',
    'Checklist',
    ...checklistAsText(checklist),
    '',
    `Documents: ${documents.new} new, ${documents.changed} changed, ${documents.unchanged} unchanged.`,
    '',
    'Mentions',
    ...mentions.map((d) => `  ${String(d.mentions).padStart(4)}  ${d.url}`),
    '',
    `Candidates: judged ${tallyAsText(counts.judged)}; waiting ${tallyAsText(counts.waiting)}.`,
    ...candidates.map((c) => `  ${c.title} (${c.key}, ${c.category.key}): ${standingAsText(c)}`),
    '',
    'Log',
    ...log.map((l) => `  ${stamp(l.at)}  ${l.action.padEnd(22)} ${l.message}`),
  ].join('\n')
}

// The approval table for a person: the same facts as --full, as lines.
function approvalAsText({ sweep, verdicts, edits, questions, open }) {
  return [
    `Approval of Sweep ${sweep.id}: ${sweep.entity.name}, ${sweep.category.title}${sweep.open ? '' : ' (approved)'}`,
    '',
    `Verdicts (${verdicts.length})`,
    ...verdicts.map((c) => `  ${c.verdict.padEnd(12)} ${c.title} (${c.key}, ${c.category.key}): ${c.reason}`),
    '',
    `Pending Edits, least sure first (${edits.length})`,
    ...edits.map((e) => `  ${e.confidence.toFixed(2)}  ${e.id}  ${e.operation} ${e.candidate?.title ?? e.target_id} in ${e.target_table}`),
    '',
    `Questions (${questions.length})`,
    ...questions.map((c) => `  ${c.title} (${c.key}): ${c.waiting_on}`),
    '',
    `Open: ${tallyAsText(open)}.`,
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
  'sweep approval': async (db, { values, positionals }) => {
    const table = await approvalTable(db, positionals[0])
    return values.full ? table : approvalAsText(table)
  },
  'sweep approve': (db, { positionals, by }) => approveSweep(db, { sweepId: positionals[0], by }),
  'sweep report': async (db, { values, positionals }) => {
    const report = await sweepReport(db, positionals[0])
    return values.full ? report : reportAsText(report)
  },
  'sweep coverage': async (db, { values }) => {
    const rows = await sweepCoverage(db, { entity: values.entity })
    return values.full ? rows : coverageAsText(rows)
  },
  'checklist add': (db, { values, input }) => addChecklistEntries(db, { sweepId: values.sweep, entries: input() }),
  'checklist close': (db, { values }) =>
    closeChecklistEntry(db, { sweepId: values.sweep, place: values.place, outcome: values.outcome, reason: values.reason }),
  'checklist show': (db, { values }) => sweepChecklist(db, values.sweep),
  'checklist earlier': (db, { values }) => earlierPlaces(db, { entity: values.entity }),
  'documents fetch': (db, { values }) =>
    collectDocument(db, { sweepId: values.sweep, place: values.place, url: values.url, offline: offline(values) }),
  'documents add': (db, { values }) =>
    supplyDocument(db, {
      sweepId: values.sweep,
      place: values.place,
      url: values.url,
      file: basename(values.from),
      bytes: readFileSync(values.from),
      obtained: values.obtained,
      title: values.title,
      offline: offline(values),
    }),
  'documents text': async (db, { values, positionals }) => {
    const document = await documentText(db, positionals[0])
    return values.plain ? document.text : document
  },
  'documents read': (db, { values }) => markDocumentRead(db, { sweepId: values.sweep, documentId: values.document, scope: values.scope }),
  'mentions open': (db, { values }) => openMentions(db, values.sweep),
  'mentions record': (db, { values, input }) => recordMentions(db, { sweepId: values.sweep, documentId: values.document, mentions: input() }),
  'candidates record': (db, { values, input }) => recordCandidates(db, { sweepId: values.sweep, candidates: input() }),
  'candidates find': (db, { values }) =>
    findCandidates(db, {
      entity: values.entity,
      key: values.key,
      text: values.text,
      externalId: values['external-id'],
      category: values.category,
      waitingFor: values['waiting-for'],
    }),
}

const offline = (values) => values.offline || process.env.INVENTORY_OFFLINE === '1'

const options = {
  entity: { type: 'string' },
  category: { type: 'string' },
  full: { type: 'boolean' },
  sweep: { type: 'string' },
  place: { type: 'string' },
  outcome: { type: 'string' },
  reason: { type: 'string' },
  url: { type: 'string' },
  from: { type: 'string' },
  obtained: { type: 'string' },
  title: { type: 'string' },
  offline: { type: 'boolean' },
  plain: { type: 'boolean' },
  scope: { type: 'string' },
  document: { type: 'string' },
  key: { type: 'string' },
  text: { type: 'string' },
  'external-id': { type: 'string' },
  'waiting-for': { type: 'string' },
}

await run({ argv: process.argv.slice(2), help: HELP, options, commands })
