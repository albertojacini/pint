import { Link } from '@/i18n/navigation'

interface BreadcrumbItem {
  label: string
  href?: string // undefined = current page (no link)
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[]
}

export function Breadcrumbs({ items }: BreadcrumbsProps) {
  return (
    <nav className="flex flex-wrap items-baseline gap-x-2 text-xs leading-5 mb-4">
      {items.map((item, index) => {
        const isLast = index === items.length - 1

        return (
          <span key={index} className="flex items-baseline gap-x-2">
            {index > 0 && <span aria-hidden className="text-muted-foreground">›</span>}
            {item.href && !isLast ? (
              <Link href={item.href} className="-mx-1 rounded px-1 text-foreground/80 hover:bg-accent hover:text-foreground transition-colors">
                {item.label}
              </Link>
            ) : (
              <span aria-current={isLast ? 'page' : undefined} className="text-muted-foreground">{item.label}</span>
            )}
          </span>
        )
      })}
    </nav>
  )
}
