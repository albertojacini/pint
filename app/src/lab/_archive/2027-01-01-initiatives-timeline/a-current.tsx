export const idea = 'What ships: the 60 most relevant projects that have a start date; ties are cut in alphabetical order.'

import { InitiativesTimeline } from './shipped-timeline'
import { TODAY, terms, type Project } from './data'

/** TIMELINE_LIMIT in lib/actions/initiatives.ts. */
const LIMIT = 60

export function Current({ projects }: { projects: Project[] }) {
  return (
    <InitiativesTimeline
      today={TODAY}
      terms={terms}
      items={projects
        .filter((p) => p.startedOn)
        .slice(0, LIMIT)
        .map((p) => ({ ...p, startedOn: p.startedOn!, standing: p.shippedStanding, href: '#' }))}
    />
  )
}
