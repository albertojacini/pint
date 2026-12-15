/**
 * The approval table: where every Sweep ends. The user reads it, overturns
 * Verdicts, answers questions and approves or rejects Edits (`pnpm research
 * edits`), then approves the Sweep. Read only. Vocabulary: GLOSSARY.md,
 * "Pipeline".
 */

import { sweepReport, findCandidates, WAITING_FOR } from './store.mjs'
import { pendingEdits } from '../research/edits.mjs'

/**
 * Everything the user decides on at the end of a Sweep.
 * @returns {{ sweep,
 *   verdicts: object[]  every Candidate the Sweep recorded or changed that has
 *     a Verdict, rejections included, as findCandidates, by title;
 *   edits: object[]  the Sweep's pending Edits, least sure first, as pendingEdits;
 *   questions: object[]  Candidates of the Entity under the Sweep's root
 *     waiting for the user's answer (the question in waiting_on);
 *   open: { [waiting_for]: n }  how many Candidates of the Entity under the
 *     Sweep's root are open, by what they wait for, whichever Sweep recorded them;
 *   since: what changed since the last Sweep of the root (sinceLastSweep);
 *   no_longer_seen: records under the root no current Document names, listed
 *     for the user with no Edit (noLongerSeen) }}
 */
export async function approvalTable(db, sweepId) {
  const { sweep, since, candidates } = await sweepReport(db, sweepId)
  const under = { entity: sweep.entity.id, category: sweep.category.id }
  const open = {}
  for (const waitingFor of WAITING_FOR) open[waitingFor] = (await findCandidates(db, { ...under, waitingFor })).length
  return {
    sweep,
    verdicts: candidates.filter((c) => c.verdict),
    edits: await pendingEdits(db, { sweepId }),
    questions: await findCandidates(db, { ...under, waitingFor: 'answer' }),
    open,
    since,
    no_longer_seen: since.no_longer_seen,
  }
}
