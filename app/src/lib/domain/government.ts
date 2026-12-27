// Allowed values for the government part of the model. The database schema,
// the read functions and the UI all take their lists from here, so a status
// offered in a filter is always one the database accepts.
// Meaning of the terms: GLOSSARY.md.

export const PROVISION_STATUSES = ['planned', 'active', 'suspended', 'ended'] as const
export type ProvisionStatus = (typeof PROVISION_STATUSES)[number]

export const INITIATIVE_STATUSES = ['announced', 'planned', 'in_progress', 'delivered', 'dropped'] as const
export type InitiativeStatus = (typeof INITIATIVE_STATUSES)[number]

// A record whose life is over, by its status or by a day that has passed:
// nothing in it can change any more. today: YYYY-MM-DD.
export function isOver(
  record:
    | { kind: 'provision'; status: ProvisionStatus | null; endsOn: string | null }
    | { kind: 'initiative'; status: InitiativeStatus | null; endedOn: string | null },
  today: string
): boolean {
  if (record.kind === 'provision') return record.status === 'ended' || (record.endsOn !== null && record.endsOn < today)
  return record.status === 'delivered' || record.status === 'dropped' || (record.endedOn !== null && record.endedOn <= today)
}

// What an initiative does to a provision it targets.
export const INITIATIVE_EFFECTS = ['creates', 'changes', 'ends'] as const
export type InitiativeEffect = (typeof INITIATIVE_EFFECTS)[number]

// What a Change is about; meaning on gov_changes.kind. None of them is a
// lifecycle date, which the record itself holds.
export const CHANGE_KINDS = ['step', 'postponed', 'cost', 'status', 'parameter', 'other'] as const
export type ChangeKind = (typeof CHANGE_KINDS)[number]

// What a Figure is: what was promised, or what is.
export const FIGURE_STANDINGS = ['intended', 'observed'] as const
export type FigureStanding = (typeof FIGURE_STANDINGS)[number]
