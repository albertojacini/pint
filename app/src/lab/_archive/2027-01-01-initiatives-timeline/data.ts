// The question: how the overview's timeline can show (nearly) every Initiative
// of an Entity, not the 60 it picks today. Everything in `milano` is the prod
// snapshot of 2027-01-01, nothing invented, except the Italian names of the
// root Categories, which Pint does not have yet. `odd` is written by hand.
import snapshot from '@/fixtures/comune-di-milano.json'
import {
  getDeliverySlip,
  getDeliveryStanding,
  type DeliveryChange,
  type DeliverySlip,
  type InitiativeDeliveryInput,
} from '@/lib/domain/initiative-delivery'
import type { DeliveryStanding } from './shipped-timeline'

export const TODAY = '2027-01-01'

const ROOTS_IT: Record<string, string> = {
  'government-and-administration': 'Governo e amministrazione',
  finance: 'Finanze',
  'public-safety-and-justice': 'Sicurezza e giustizia',
  'defence-and-foreign-affairs': 'Difesa ed esteri',
  economy: 'Economia',
  labour: 'Lavoro',
  'transport-and-infrastructure': 'Trasporti e infrastrutture',
  'energy-and-utilities': 'Energia e servizi di rete',
  environment: 'Ambiente',
  'housing-and-urban-development': 'Casa e urbanistica',
  health: 'Salute',
  'social-protection': 'Protezione sociale',
  education: 'Istruzione',
  'culture-sport-and-leisure': 'Cultura, sport e tempo libero',
}

export type Project = {
  key: string
  title: string
  tagline: string | null
  root: { key: string; title: string; titleIt: string }
  relevance: number
  /** As the page computes it, plus two it lacks: not begun yet, and not known. */
  standing: DeliveryStanding | 'planned' | 'unknown'
  /** Work has begun (or is over): false while announced or planned. */
  begun: boolean
  firstNamedOn: string | null
  startedOn: string | null
  targetOn: string | null
  endedOn: string | null
  slip: DeliverySlip
  /** As the page computes it today. */
  shippedStanding: DeliveryStanding
}

const categories = new Map(
  (snapshot.categories as Array<{ key: string; parent: string | null; title: string }>).map((c) => [c.key, c])
)
function rootOf(key: string): Project['root'] {
  let c = categories.get(key)!
  while (c.parent) c = categories.get(c.parent)!
  return { key: c.key, title: c.title, titleIt: ROOTS_IT[c.key] }
}

const moves = new Map<string, DeliveryChange[]>()
for (const change of snapshot.changes) {
  if (change.target.type !== 'initiative') continue
  moves.set(change.target.key, [...(moves.get(change.target.key) ?? []), change as unknown as DeliveryChange])
}

/** The days something happened to an Initiative (an approval, funding, a tender), by its key. Not those dated only by when Pint saw them. */
export const steps = new Map<string, string[]>()
for (const change of snapshot.changes) {
  if (change.target.type !== 'initiative' || change.seen) continue
  steps.set(change.target.key, [...(steps.get(change.target.key) ?? []), change.date].sort())
}

export const terms = snapshot.administrations.map((a) => ({
  key: a.termStart,
  start: a.termStart,
  end: a.termEnd as string | null,
}))

/** The same Administrations by mayor, whose name the snapshot has only inside the description. */
export const mayors = snapshot.administrations.map((a) => ({
  mayor: a.description.match(/(?:led by|term of) (.+)$/)![1],
  start: a.termStart,
  end: a.termEnd as string | null,
}))

export const milano: Project[] = snapshot.initiatives
  .map((i): Project => {
    const input = { ...i, status: i.status as InitiativeDeliveryInput['status'] } as InitiativeDeliveryInput
    // The two words it learned with this question were 'under_way' before.
    const standing = getDeliveryStanding(input, TODAY)
    const shippedStanding = standing === 'planned' || standing === 'unknown' ? 'under_way' : standing
    const begun = input.status !== 'planned' && input.status !== 'announced'
    return {
      key: i.slug,
      title: i.title,
      tagline: i.tagline,
      root: rootOf(i.category),
      relevance: i.relevance ?? 2,
      standing:
        input.status === null ? 'unknown' : !begun && shippedStanding === 'under_way' ? 'planned' : shippedStanding,
      begun,
      firstNamedOn: i.firstNamedOn,
      startedOn: i.startedOn,
      targetOn: i.targetOn,
      endedOn: i.endedOn,
      slip: getDeliverySlip(input, moves.get(i.slug) ?? []),
      shippedStanding,
    }
  })
  .sort((a, b) => b.relevance - a.relevance || a.title.localeCompare(b.title, 'it'))

/** By hand: one of each awkward kind, in two Categories. */
const odd1 = (over: Partial<Project>): Project => ({
  ...milano.find((p) => p.root.key === 'transport-and-infrastructure')!,
  tagline: null,
  relevance: 3,
  standing: 'under_way',
  begun: true,
  firstNamedOn: null,
  startedOn: null,
  targetOn: null,
  endedOn: null,
  slip: { firstDeadline: null, moves: 0 },
  ...over,
  key: over.title!,
})
const health = rootOf('health')
export const odd: Project[] = [
  odd1({ title: 'Iniziato prima della prima Amministrazione', startedOn: '1998-03-01', endedOn: '2009-06-01', standing: 'delivered' }),
  odd1({ title: 'Promesso ben oltre la fine della linea', startedOn: '2024-02-01', targetOn: '2040-01-01' }),
  odd1({ title: 'Solo la fine', endedOn: '2011-03-26', standing: 'delivered' }),
  odd1({ title: 'Previsto e già in ritardo', begun: false, standing: 'overdue', firstNamedOn: '2018-05-01', targetOn: '2024-06-30' }),
  odd1({ title: 'Nessuna data, molto rilevante', relevance: 4 }),
  odd1({ title: 'Abbandonato', standing: 'dropped', firstNamedOn: '2020-01-01', endedOn: '2025-07-15' }),
  odd1({ title: 'Stato non noto', standing: 'unknown', relevance: 1, firstNamedOn: '2022-01-01' }),
  odd1({ title: 'Unico della sua categoria, senza data', root: health, relevance: 1 }),
]
