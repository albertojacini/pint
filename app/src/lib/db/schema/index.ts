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

// Not exported: inventory.ts (inventory_*) and research.ts (research_edits).
// The app is given no access to them: RLS shuts them to everyone but the
// database owner, and this client connects as the owner, so the only guard is
// that the app does not know them. Only the scripts in tooling/scripts read
// and write them. schema/app-access.test.ts checks nothing under src imports
// them; drizzle.config.ts lists them for drizzle-kit.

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
