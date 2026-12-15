// Allowed values for the government part of the model. The database schema,
// the read functions and the UI all take their lists from here, so a status
// offered in a filter is always one the database accepts.
// Meaning of the terms: GLOSSARY.md.

export const PROVISION_STATUSES = ['planned', 'active', 'suspended', 'ended'] as const
export type ProvisionStatus = (typeof PROVISION_STATUSES)[number]

export const INITIATIVE_STATUSES = ['announced', 'planned', 'in_progress', 'delivered', 'dropped'] as const
export type InitiativeStatus = (typeof INITIATIVE_STATUSES)[number]

// What an initiative does to a provision it targets.
export const INITIATIVE_EFFECTS = ['creates', 'changes', 'ends'] as const
export type InitiativeEffect = (typeof INITIATIVE_EFFECTS)[number]
