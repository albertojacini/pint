#!/usr/bin/env node
/**
 * Command line for the research pipeline: `pnpm gov-pipeline <command>`.
 * A thin shell over pipeline.mjs; `--help` prints the text below.
 */

import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { resolveTarget, describeTarget, connect } from './target.mjs'
import {
  startRun,
  recordCandidates,
  recordMentions,
  findCandidates,
  proposeEdits,
  listPendingEdits,
  decideEdits,
  applyEdits,
  findProvisions,
  findInitiatives,
  findAdministrations,
  findCategories,
  syncCategories,
  inTransaction,
  dryRun,
} from './pipeline.mjs'
import { categoriesTree } from './categories-tree.mjs'
import { checkCandidates } from './check.mjs'

export const HELP = `pnpm gov-pipeline <command> [options]

The research pipeline's working memory (Runs, Candidates, Mentions) and the
only way to write researched data to product tables (Edits). Vocabulary:
GLOSSARY.md, "Pipeline". Field meanings: app/src/lib/db/schema/gov-pipeline.ts.

Results are printed as JSON on stdout; the target database is printed on
stderr before anything runs. Records use the column names of the
gov_pipeline_* tables, so output can be fed back as input.

Commands

  run start --entity <id|slug|name> --request <sweep|vet|review|enrich|migration>
            [--scope <text>] [--by <name>]
      Start a Run. Prints the Run; pass its id as --run to the commands below.

  candidates record --run <id>                                  (JSON input)
      Create or update Candidates of the Run's Entity, matched by key. A field
      left out keeps its stored value; the key never changes. Input: an array of
        { "key", "title", "verdict", "kind"?, "names"?, "reason"?, "tagline"?,
          "status"?, "parent_key"?, "external_ids"?, "notes"?, "provision_id"?,
          "initiative_id"?, "mentions"? }
      kind: provision (default) | initiative
      status: of a Provision, planned | active | suspended | ended; of an
        Initiative, planned | in_progress | delivered | dropped.
      parent_key: Provisions only. The key of the Candidate it sits under. A
        Provision created from the Candidate is put under its parent's Provision.
      verdict: new | same-as-existing | not-a-provision | not-an-initiative |
        other-entity | unresolved
        not-a-provision goes on a provision Candidate only, not-an-initiative
        on an initiative Candidate only.
      mentions: as for "mentions record", without the key.

  candidates find --entity <id|slug|name> [--kind <kind>] [--key <key>]
                  [--text <wording>] [--external-id <scheme>=<value>]
      Candidates to match a new Mention against. --text matches a title or one
      of the names, ignoring case. With several filters, a Candidate matching
      any of them is returned; with none, all Candidates of the Entity.

  candidates check --entity <id|slug|name>
      Check the Entity's Candidates against the rules the tables do not
      enforce: a reason on each; a tagline and a real status on each accepted
      Provision or Initiative; a parent that exists and is accepted, on
      Provisions only; no name answered to by two accepted Candidates of one
      kind. Prints one line per problem, [] when sound.

  mentions record --run <id>                                    (JSON input)
      Append Mentions. One already stored (same Candidate, URL and wording) is
      skipped. Input: an array of
        { "key", "kind"?, "wording", "url", "seen_on"?, "context"? }
      key: the Candidate's. seen_on: YYYY-MM-DD, today if left out.

  edits propose --run <id>                                      (JSON input)
      Propose Edits. Each is checked against the target table before it is
      stored (unknown column, bad value, missing row); one bad Edit stores
      none. They are applied in the order given. Input: an array of
        { "operation", "class", "confidence", "payload"?, "sources"?,
          "left_empty"?, "candidate_id"?, "target_id"?, "merge_source_id"?,
          "target_table"? }
      operation:
        create  insert a row. With candidate_id the payload starts from the
                Candidate (entity_id, title, slug = key, tagline, status).
                On gov_initiative_provisions the payload is the whole row:
                { "initiative_id", "provision_id", "effect" }, effect being
                creates | changes | ends.
        update  set the payload's fields on row target_id.
        status  set only "status" on row target_id.
        merge   fold row merge_source_id into row target_id: what points at
                the source is re-pointed, the source is deleted, and the
                payload's fields, if any, are set on the target.
      payload: column -> value, only the fields written.
      sources: where each fact was read, payload field -> the URLs of the
        pages read for it, or "TO VERIFY" for a value recalled from memory:
          { "starts_on": ["https://…"], "description": "TO VERIFY" }
        An update must give them, and so must any Edit on
        gov_initiative_provisions; the others may. When given, every payload
        field has one, and a "TO VERIFY" caps confidence at 0.5.
      left_empty: the fields researched and left empty, field -> the reason
        in one sentence (no page gives it, or there is no bound on that side):
          { "starts_on": "No page read gives the day it opened." }
        On an update only, for fields "provisions find" or "initiatives find"
        can list as lacking that are empty on the row and not in the payload.
        An update may hold nothing else.
      class: what kind of fact, e.g. identity | enrichment | target.
      confidence: 0 to 1.
      target_table: gov_provisions | gov_initiatives | gov_initiative_provisions.
        Default: the table of the Candidate's kind when candidate_id is given,
        else gov_provisions. An update, status or merge of an Initiative
        without candidate_id names gov_initiatives.
      An Edit that sets planned_cost or actual_cost on an Initiative also sets
      "currency", unless the row has one.

  edits pending [--run <id>] [--entity <id|slug|name>]
      Pending Edits for review, least confident first, then as proposed. Each
      comes with its Candidate and, when it changes a row, the row's current
      values.

  edits approve <edit id>... | --run <id>   [--by <name>]
  edits reject  <edit id>... | --run <id>   [--by <name>]
      Decide pending Edits: the ones named, or all pending Edits of a Run.

  edits apply <edit id>... | --run <id> | --entity <id|slug|name>
      Write approved Edits to the product table, one transaction each, in the
      order they were proposed: the ones named, the approved Edits of a Run,
      or those of an Entity. One of the three is required.

  provisions find --entity <id|slug|name> [--key <key>]
                  [--lacking any|<field>,<field>...] [--category <id|path|title>]
      Accepted Provisions of the Entity, to enrich: each with its Category's
      path, the fields it lacks, the empty fields research left so with the
      reason (left_empty), and its Candidates with their Mentions.
      --key: one Provision, by its slug or a Candidate's key.
      --lacking: only those lacking one of the fields named, or any of them:
        starts_on | ends_on | category_id | description
        A field is lacking when it is empty, no pending or approved Edit sets
        it, and no Edit that was not rejected leaves it empty with a reason.
        starts_on is not lacking on a planned Provision; ends_on is lacking
        only on an ended one.
      --category: only those under that Category, and those with none yet.

  initiatives find --entity <id|slug|name> [--key <key>]
                   [--lacking any|<field>,<field>...] [--category <id|path|title>]
      Accepted Initiatives of the Entity, to enrich: each with the name of the
      Administration that launched it, the Provisions it targets (targets),
      the fields it lacks, the empty fields research left so with the reason
      (left_empty), and its Candidates with their Mentions.
      --key: one Initiative, by its slug or a Candidate's key.
      --lacking: only those lacking one of the fields named, or any of them:
        administration_id | started_on | target_on | ended_on | planned_cost |
        actual_cost | description | targets
        Lacking means the same as for Provisions. started_on is not lacking on
        a planned Initiative; ended_on and actual_cost are lacking only on a
        delivered or dropped one; targets is lacking while the Initiative
        targets no Provision and no Edit waiting gives it one.
      --category: only those targeting a Provision under that Category, and
        those targeting none yet.

  administrations find --entity <id|slug|name> [--on <YYYY-MM-DD>]
      The Entity's Administrations with their terms, oldest first. --on: only
      the one in office that day (a term includes its first day, not its last).

  categories find [--text <words>]
      The Category tree, the same for every Entity: each node with its id, its
      path from the root and a line on what belongs there. --text matches part
      of a path, ignoring case.

  categories sync [--commit]
      Make the Category tree in the database match the one in git
      (tooling/scripts/gov-pipeline/categories-tree.mjs), matching by key: new
      keys are created, changed nodes are renamed or moved in place, keys no
      longer in the file are deleted. Refused while anything points at a
      Category to delete. Prints what changes; writes it only with --commit.

Options

  --prod          Target production, read from .env.prod
                  (DATABASE_CONNECTION_POOLER_URL). Default: the local
                  database, or DATABASE_URL.
  --json <json>   JSON input inline.
  --file <path>   JSON input from a file. With neither, it is read from stdin.
  --by <name>     Who is running or deciding. Default: $USER.
  --help          Print this.

Example

  pnpm gov-pipeline run start --entity comune-di-milano --request vet --scope "Zone 30"
  pnpm gov-pipeline candidates record --run <run> --json '[{"key":"zone-30","title":"Zone 30","verdict":"new","tagline":"Strade a 30 km/h","status":"active"}]'
  pnpm gov-pipeline edits propose --run <run> --json '[{"operation":"create","candidate_id":"<candidate>","class":"identity","confidence":0.9}]'
  pnpm gov-pipeline edits pending --run <run>
  pnpm gov-pipeline edits approve --run <run>
  pnpm gov-pipeline edits apply --run <run>
`

const OPTIONS = {
  prod: { type: 'boolean', default: false },
  help: { type: 'boolean', default: false },
  commit: { type: 'boolean', default: false },
  json: { type: 'string' },
  file: { type: 'string' },
  by: { type: 'string' },
  run: { type: 'string' },
  entity: { type: 'string' },
  request: { type: 'string' },
  scope: { type: 'string' },
  kind: { type: 'string' },
  key: { type: 'string' },
  text: { type: 'string' },
  'external-id': { type: 'string' },
  lacking: { type: 'string' },
  category: { type: 'string' },
  on: { type: 'string' },
}

function readInput({ json, file }) {
  return JSON.parse(json ?? readFileSync(file ?? 0, 'utf8'))
}

// command -> (db, options, ids) => result
const COMMANDS = {
  'run start': (db, o) =>
    startRun(db, { entity: o.entity, request: o.request, scope: o.scope, runBy: o.by }),
  'candidates record': (db, o) => recordCandidates(db, { runId: o.run, candidates: readInput(o) }),
  'candidates find': (db, o) => {
    const [scheme, value] = o['external-id']?.split('=') ?? []
    return findCandidates(db, {
      entity: o.entity,
      kind: o.kind,
      key: o.key,
      text: o.text,
      externalId: scheme && { scheme, value },
    })
  },
  'candidates check': (db, o) => checkCandidates(db, { entity: o.entity }),
  'mentions record': (db, o) => recordMentions(db, { runId: o.run, mentions: readInput(o) }),
  'edits propose': (db, o) => proposeEdits(db, { runId: o.run, edits: readInput(o) }),
  'edits pending': (db, o) => listPendingEdits(db, { runId: o.run, entity: o.entity }),
  'edits approve': (db, o, ids) => decideEdits(db, { ids, runId: o.run, decision: 'approve', by: o.by }),
  'edits reject': (db, o, ids) => decideEdits(db, { ids, runId: o.run, decision: 'reject', by: o.by }),
  'edits apply': (db, o, ids) => applyEdits(db, { ids, runId: o.run, entity: o.entity }),
  'provisions find': (db, o) =>
    findProvisions(db, {
      entity: o.entity,
      key: o.key,
      lacking: o.lacking === 'any' ? 'any' : o.lacking?.split(','),
      category: o.category,
    }),
  'initiatives find': (db, o) =>
    findInitiatives(db, {
      entity: o.entity,
      key: o.key,
      lacking: o.lacking === 'any' ? 'any' : o.lacking?.split(','),
      category: o.category,
    }),
  'administrations find': (db, o) => findAdministrations(db, { entity: o.entity, on: o.on }),
  'categories find': (db, o) => findCategories(db, { text: o.text }),
  'categories sync': async (db, o) => ({
    committed: o.commit,
    ...(await (o.commit ? inTransaction : dryRun)(db, () => syncCategories(db, categoriesTree))),
  }),
}

async function main() {
  const { values, positionals } = parseArgs({ options: OPTIONS, allowPositionals: true })
  const command = COMMANDS[positionals.slice(0, 2).join(' ')]
  if (values.help || !command) {
    console.log(HELP)
    // Not process.exit: it can cut a long text short when stdout is a pipe.
    process.exitCode = values.help ? 0 : 1
    return
  }
  const ids = positionals.slice(2)
  const options = { ...values, by: values.by ?? process.env.USER }

  const target = resolveTarget({ prod: values.prod })
  console.error(describeTarget(target))
  const db = await connect(target)
  const result = await command(db, options, ids.length ? ids : undefined)
  console.log(JSON.stringify(result, null, 2))
  await db.end()
}

await main()
