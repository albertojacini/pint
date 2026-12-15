// ============================================================================
// SCHEMA INDEX
// Flat exports of all table definitions for Drizzle ORM
// ============================================================================

// accounts
export { profiles, accessRequests } from './accounts'

// government
export {
  entities,
  entityRelations,
  people,
  administrations,
  members,
  provisionTypes,
  provisions,
  provisionTypeAssocs,
  provisionArtifacts,
  initiatives,
  initiativeProvisions,
  recordDocuments,
  changes,
} from './government'

// gov-pipeline
export {
  govPipelineRuns,
  govPipelineCandidates,
  govPipelineMentions,
  govPipelineEdits,
} from './gov-pipeline'

// inventory
export {
  inventorySweeps,
  inventoryChecklistEntries,
  inventoryChecklistEntryDocuments,
  inventoryMentions,
  inventoryCandidates,
  inventoryCandidateMentions,
  inventorySweepLog,
} from './inventory'

// research
export { researchEdits } from './research'

// taxonomy
export { categories, tags, taggables } from './taxonomy'

// policies
export { goals, measurables, ideas, effects, contributions, stakeholders } from './policies'

// sources
export { publishers, documents } from './sources'

// events
export { events } from './events'

// knowledge
export { artifacts, artifactSources } from './knowledge'

// discussions
export {
  posts as discPosts,
  comments as discComments,
  votes as discVotes,
  proposalVotes as discProposalVotes,
} from './discussions'

// voter-budget
export {
  items as gamvotItems,
  sessions as gamvotSessions,
  votes as gamvotVotes,
} from './voter-budget'
