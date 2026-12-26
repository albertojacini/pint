import { getEntityPoints } from '@/lib/actions/timeline'
import { initiativePath, provisionPath } from '@/lib/utils'
import { EntityPoints } from './entity-points'

export async function EntityPointsLoader({ entity }: { entity: { id: string; slug: string } }) {
  const { recent, coming } = await getEntityPoints(entity.id)
  const item = ({ record, point }: (typeof recent)[number]) => ({
    title: record.title,
    href: (record.kind === 'provision' ? provisionPath : initiativePath)(entity, record),
    currency: record.currency,
    point,
  })
  return <EntityPoints recent={recent.map(item)} coming={coming.map(item)} />
}
