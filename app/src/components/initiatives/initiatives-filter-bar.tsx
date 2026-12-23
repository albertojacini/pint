import { useTranslations } from 'next-intl'
import { Input } from '@/components/ui/input'
import { Link } from '@/i18n/navigation'
import { INITIATIVE_STATUSES, type InitiativeStatus } from '@/lib/domain/government'
import { cn } from '@/lib/cn'

interface InitiativesFilterBarProps {
  /** The page's own address, without filters. */
  path: string
  filters: { search?: string; status?: InitiativeStatus; category?: string }
}

/** Search and status, both kept in the address: a plain form and plain links. */
export function InitiativesFilterBar({ path, filters }: InitiativesFilterBarProps) {
  const t = useTranslations('initiatives')
  const tc = useTranslations('common')

  const hrefFor = (status?: InitiativeStatus) => {
    const params = new URLSearchParams(
      Object.entries({ ...filters, status }).filter((e): e is [string, string] => Boolean(e[1]))
    )
    return params.size > 0 ? `${path}?${params}` : path
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <form className="w-full max-w-md md:w-72">
        {filters.status && <input type="hidden" name="status" value={filters.status} />}
        {filters.category && <input type="hidden" name="category" value={filters.category} />}
        <Input
          key={filters.search}
          type="search"
          name="search"
          aria-label={tc('search')}
          placeholder={tc('search')}
          defaultValue={filters.search}
        />
      </form>
      <div className="flex flex-wrap gap-1 text-sm">
        {[undefined, ...INITIATIVE_STATUSES].map((status) => (
          <Link
            key={status ?? 'all'}
            href={hrefFor(status)}
            aria-current={filters.status === status ? 'true' : undefined}
            className={cn(
              'rounded-full px-3 py-1 hover:bg-accent',
              filters.status === status && 'bg-foreground text-background hover:bg-foreground'
            )}
          >
            {status ? t(status) : tc('all')}
          </Link>
        ))}
      </div>
    </div>
  )
}
